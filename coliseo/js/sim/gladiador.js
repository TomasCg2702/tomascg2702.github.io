// Un gladiador: 11 cuerpos rígidos unidos por articulaciones, con "músculos" que los llevan hacia una pose.
// Con fuerza = 1 está parado y responde; con fuerza = 0 es un muñeco de trapo. Todo lo cómico sale de lo que pasa en el medio.
import { V, Q, add, sub, mul, mad, dot, cross, len, lenH, dist, distH, norm, clampLen, clamp, lerp, smooth, fwdOf, angDiff, qmul, qinv, qrot, qx, qy, qz, limb, segDist } from './math.js';
import { gustaGolpe } from './azotes.js';
import { nuevosPies, nuevoBal, nuevoPen, juntaPies, desequilibra, hamaca, pendula, camina, altoCadera, inclinado, VEL, CORRE } from './pies.js';
import { buscaSoga, puntoSoga } from './sogas.js';
import { escalar, agarraMundo, bordeCerca, dondeMano } from './trepada.js';

export const S = 1.12;                    // escala del modelo
export const G = 17;                      // gravedad
export const ALTO = 0.97 * S * 0.9;       // altura de la pelvis parado (~0.98 m)
const BRAZO = 0.2415 * S, ANTEB = 0.315 * S; // hombro-codo, codo-puño
export const LARGO_BRAZO = BRAZO + ANTEB;
const MUSLO = 0.396 * S, PANTORRILLA = 0.47 * S;

// Partes. El orden es el que viaja por la red y el que usa el dibujo.
export const P = { PELVIS: 0, PECHO: 1, CABEZA: 2, BRI: 3, ABI: 4, BRD: 5, ABD: 6, MUI: 7, PII: 8, MUD: 9, PID: 10 };
export const N_PARTES = 11;
const M = (x, y, z = 0) => V(x * S, y * S, z * S);
export const REPOSO = [
  M(0, 0.90), M(0, 1.21), M(0, 1.60),
  M(0.175, 1.20), M(0.175, 0.93), M(-0.175, 1.20), M(-0.175, 0.93),
  M(0.101, 0.668), M(0.101, 0.27), M(-0.101, 0.668), M(-0.101, 0.27),
];
const MASA = [13, 20, 5, 2.6, 2.2, 2.6, 2.2, 7, 4.2, 7, 4.2];
export const MASA_TOTAL = MASA.reduce((a, b) => a + b, 0);
const RADIO = [0.19, 0.21, 0.17, 0.09, 0.1, 0.09, 0.1, 0.11, 0.1, 0.11, 0.1];
// articulaciones: [padre, hijo, ancla en el espacio de reposo, tipo]
const ARTIC = [
  [0, 1, M(0, 1.03), 'bola'], [1, 2, M(0, 1.44), 'bola'],
  [1, 3, M(0.175, 1.32), 'bola'], [3, 4, M(0.175, 1.0785), 'codo'],
  [1, 5, M(-0.175, 1.32), 'bola'], [5, 6, M(-0.175, 1.0785), 'codo'],
  [0, 7, M(0.101, 0.866), 'bola'], [7, 8, M(0.101, 0.47), 'rodilla'],
  [0, 9, M(-0.101, 0.866), 'bola'], [9, 10, M(-0.101, 0.47), 'rodilla'],
];
// límites blandos cuando está flojo: [hijo, padre, giro central, ángulo máximo]
const LIMITES = [[1, 0, qx(0.25), 0.7], [2, 1, qx(0), 0.75], [3, 1, qx(-0.9), 1.9], [5, 1, qx(-0.9), 1.9], [7, 0, qx(-0.75), 1.15], [9, 0, qx(-0.75), 1.15]];
const CADERA = [sub(M(0.101, 0.866), REPOSO[0]), sub(M(-0.101, 0.866), REPOSO[0])];
// articulaciones de cada miembro vistas desde su hueso de arriba: hombro o cadera, codo o rodilla
const EJES = {}; for (const i of [3, 5, 7, 9]) EJES[i] = [ARTIC.find((x) => x[1] === i)[2], ARTIC.find((x) => x[1] === i + 1)[2]].map((p) => sub(p, REPOSO[i]));
export const HOMBRO = [sub(M(0.175, 1.32), REPOSO[1]), sub(M(-0.175, 1.32), REPOSO[1])];
export const PUÑO = [sub(M(0.175, 0.765), REPOSO[4]), sub(M(-0.175, 0.765), REPOSO[6])];
export const EMPUÑE = { y: 0.6, z: 0.8 }; // hacia dónde apunta el arma en el puño: entre el antebrazo y los nudillos

// grupos de choque: (es << 16) | choca con
export const B = { FIJO: 1, COSA: 2, SUELTO: 512 };
export const bitDe = (i) => 4 << i;
const TODOS = 0xfc;
export const grupo = (es, con) => ((es << 16) | con) >>> 0;
export const RAYO_MUNDO = grupo(0xffff, B.FIJO);
export const RAYO_PISO = grupo(0xffff, B.FIJO | B.COSA);

// mx/mz: para dónde caminar (en el mundo). yaw/pitch: para dónde mira, y ahí van los brazos. flojo: hacerse el muerto. Los demás son contadores de toques
const NADA = { mx: 0, mz: 0, agachado: false, corre: false, flojo: false, yaw: 0, pitch: 0, L: false, R: false, nL: 0, nR: 0, salto: 0, patada: 0, planchazo: 0, usar: 0 };
export const entradaVacia = () => ({ ...NADA });

export class Gladiador {
  constructor(juego, i, datos) {
    Object.assign(this, { juego, i, ...datos });
    this.R = juego.R; this.w = juego.w;
    this.bit = bitDe(i);
    this.b = []; this.c = [];
    this.in = entradaVacia(); this.antes = entradaVacia();
    this.puntos = 0; this.rondas = 0; this.eliminado = false;
    this.stats = { golpes: 0, ko: 0, tiradas: 0, caidas: 0 };
    this.arma = null; this.corona = false;
    this.creaCuerpos();
    this.reinicia(V(0, 0, 0), 0);
  }

  creaCuerpos() {
    const { R, w } = this;
    const cd = R.ColliderDesc;
    const hechos = [
      [cd.ball(0.165)],
      [cd.capsule(0.075, 0.175)],
      [cd.ball(0.145)],
      [cd.capsule(0.08, 0.055)],
      [cd.capsule(0.09, 0.05), cd.ball(0.075).setTranslation(PUÑO[0].x, PUÑO[0].y, 0)],
      [cd.capsule(0.08, 0.055)],
      [cd.capsule(0.09, 0.05), cd.ball(0.075).setTranslation(PUÑO[1].x, PUÑO[1].y, 0)],
      [cd.capsule(0.13, 0.08)],
      [cd.capsule(0.15, 0.058), cd.cuboid(0.05, 0.035, 0.12).setTranslation(0, -0.265, 0.06)],
      [cd.capsule(0.13, 0.08)],
      [cd.capsule(0.15, 0.058), cd.cuboid(0.05, 0.035, 0.12).setTranslation(0, -0.265, 0.06)],
    ];
    for (let k = 0; k < N_PARTES; k++) {
      const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(REPOSO[k].x, REPOSO[k].y, REPOSO[k].z).setCanSleep(false).setLinearDamping(0.05).setAngularDamping(1.2));
      const cs = hechos[k].map((d) => w.createCollider(d.setMass(MASA[k] / hechos[k].length).setRestitution(0.05).setFrictionCombineRule(R.CoefficientCombineRule.Min), b));
      b.userData = { g: this, k };
      this.b.push(b); this.c.push(...cs.map((c) => ({ c, k })));
    }
    // parachoques bajo la pelvis: mientras está parado, impide caminar a través de paredes y cajones
    this.guarda = w.createCollider(cd.capsule(0.14, 0.18).setTranslation(0, -0.24, 0).setMass(0.01).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min), this.b[0]);
    for (const [p, h, a, tipo] of ARTIC) {
      const a1 = sub(a, REPOSO[p]), a2 = sub(a, REPOSO[h]);
      const j = tipo === 'bola' ? R.JointData.spherical(a1, a2) : R.JointData.revolute(a1, a2, V(1, 0, 0));
      if (tipo === 'codo') { j.limitsEnabled = true; j.limits = [-2.5, 0.02]; }
      if (tipo === 'rodilla') { j.limitsEnabled = true; j.limits = [-0.02, 2.4]; }
      const jt = w.createImpulseJoint(j, this.b[p], this.b[h], true);
      jt.setContactsEnabled(false);
    }
    this.sinChoque = 0;
    this.modoFlojo = null;
    this.grupos(false);
  }

  // Parado: las piernas no tocan el piso (lo sostiene un resorte). Flojo: chocan con todo.
  grupos(flojo, forzar) {
    if (this.modoFlojo === flojo && !forzar) return;
    this.modoFlojo = flojo;
    const otros = TODOS & ~this.bit & ~this.sinChoque;
    for (const { c, k } of this.c) {
      const pierna = k >= P.MUI;
      c.setCollisionGroups(grupo(this.bit, otros | B.COSA | (pierna && !flojo ? 0 : B.FIJO)));
      c.setFriction(flojo ? 0.75 : 0);
    }
    this.guarda.setCollisionGroups(flojo ? 0 : grupo(this.bit, B.FIJO | B.COSA));
    this.bajo = false;
  }
  ignora(bits) { if (this.sinChoque !== bits) { this.sinChoque = bits; this.grupos(this.modoFlojo, true); } }

  reinicia(pos, yaw) { this.corre = 0;
    this.sueltaTodo && this.sueltaTodo();
    const q = qy(yaw);
    this.b.forEach((b, k) => {
      const p = add(pos, qrot(q, REPOSO[k]));
      b.setTranslation(p, true); b.setRotation(q, true); b.setLinvel(V(), true); b.setAngvel(V(), true);
    });
    Object.assign(this, {
      yaw, vida: 100, fuerza: 1, corre: 0, flojoT: 0, koT: 0, ko: false, koN: 0, seguroT: 1, sinDaño: 0, aturdido: 0, agarre: 100,
      piso: null, enPiso: true, coyote: 0, saltoT: 0, caida: 0, fase: 0, pide: { salto: 0 }, golpe: null, combo: 0, comboT: 0, cola: null,
      frenoPatada: 0, frenoPlancha: 0, manos: [this.mano(0), this.mano(1)], trepa: null, carga: null, cargadoPor: null, sujetan: 0, escape: 0,
      lanzadoT: 0, lanzadoPor: -1, incl: V(), velAntes: V(), caidaV: 0, tambaleo: 0, tPiso: 0, tFuera: 0, fuego: 0, ultimoDe: -1, ultimoDeT: 0, quieto: 0, revive: 0, pisadoT: 0, patinoT: 0, barraT: 0, pinchoT: 0, favor: this.favor || 0,
    });
    this.pie = nuevosPies(pos, yaw); this.bal = nuevoBal(); this.pen = nuevoPen(); this.hunde = 0; this.sube = null; this.bal.fase = this.i * 1.7; this.va = V(); this.furiaT = 0; this.borracho = 0; this.arde = 0; this.muerto = false; this.giroV = 0; this.sismoT = 0;
    this.ignora(0); this.grupos(false, true);
    this.antes = { ...this.in };
  }
  mano(lado) { return { lado, t: 0, en: null, cansada: 0 }; }

  // ---- datos útiles
  pos(k = 0) { return this.b[k].translation(); }
  get pecho() { return this.b[1].translation(); }
  vel() { return this.b[0].linvel(); }
  pies() { const p = this.b[0].translation(); return V(p.x, p.y - ALTO, p.z); }
  punto(k, local) { const b = this.b[k]; return add(b.translation(), qrot(b.rotation(), local)); }
  hombro(l) { return this.punto(P.PECHO, HOMBRO[l]); }
  hombroMedio(manos) { return manos.length === 1 ? this.hombro(manos[0].lado) : mul(add(this.hombro(0), this.hombro(1)), 0.5); }
  puño(l) { return this.punto(l ? P.ABD : P.ABI, PUÑO[l]); }
  get activo() { return !this.eliminado && this.flojoT <= 0 && !this.ko && !this.cargadoPor; }
  get vivo() { return !this.eliminado; }
  esRival(o) { return o !== this && !o.eliminado && (this.eq < 0 || o.eq !== this.eq); }
  mira() { const cp = Math.cos(this.in.pitch); return V(Math.sin(this.in.yaw) * cp, Math.sin(this.in.pitch), Math.cos(this.in.yaw) * cp); }

  // los brazos siguen la mirada: para arriba, arriba; para abajo, abajo
  get elev() { return clamp(this.in.pitch * 1.7 + 0.1, -1.3, 1.4); }
  brazo() { const a = this.elev, c = Math.cos(a), y = this.in.yaw; return V(Math.sin(y) * c, Math.sin(a), Math.cos(y) * c); }

  // ---- empujones: suman velocidad pareja a todo el cuerpo (así nunca se estiran las articulaciones)
  empuja(dv, desde = 0) {
    for (let k = desde; k < N_PARTES; k++) this.b[k].applyImpulse(mul(dv, this.masas ? this.masas[k] : (this.masas = this.b.map((b) => b.mass()))[k]), true);
  }
  ponVel(v) { for (const b of this.b) b.setLinvel(v, true); }
  // lleva un cuerpo hacia una orientación; k = cuánta fuerza (0..1)
  lleva(i, q, k, ritmo = 15) {
    const b = this.b[i], r = b.rotation();
    let d = qmul(q, qinv(r));
    if (d.w < 0) d = Q(-d.x, -d.y, -d.z, -d.w);
    const s = Math.hypot(d.x, d.y, d.z), av = b.angvel();
    let t = V();
    if (s > 1e-5) { const a = 2 * Math.atan2(s, d.w); t = mul(V(d.x, d.y, d.z), Math.min(a * ritmo, 24) / s); }
    b.setAngvel(V(av.x + (t.x - av.x) * k, av.y + (t.y - av.y) * k, av.z + (t.z - av.z) * k), true);
  }

  // músculo de un brazo o una pierna: gira cada hueso alrededor de su articulación y arrastra lo que cuelga de él.
  // Lo que el miembro gana de envión lo pierde el resto del cuerpo (se junta en `rebote` y se descuenta al final de la pose)
  miembro(i, qa, qb, k, ritmo) {
    const a = this.b[i], b = this.b[i + 1], [h, r1] = EJES[i], pa = a.translation(), pb = b.translation(), hom = add(pa, qrot(a.rotation(), h)), cod = add(pa, qrot(a.rotation(), r1)), dw = (c, q) => {
      const r = c.rotation(), w = c.angvel(); let d = qmul(q, qinv(r)); if (d.w < 0) d = Q(-d.x, -d.y, -d.z, -d.w); const s = Math.hypot(d.x, d.y, d.z), m = s > 1e-5 ? Math.min(2 * Math.atan2(s, d.w) * ritmo, 24) / s : 0;
      return V((d.x * m - w.x) * k, (d.y * m - w.y) * k, (d.z * m - w.z) * k); };
    const wa = dw(a, qa), wb = dw(b, qb), va = cross(wa, sub(pa, hom)), vb = add(cross(wa, sub(cod, hom)), cross(wb, sub(pb, cod)));
    a.setAngvel(add(a.angvel(), wa), true); a.setLinvel(add(a.linvel(), va), true); b.setAngvel(add(b.angvel(), wb), true); b.setLinvel(add(b.linvel(), vb), true);
    this.rebote = add(this.rebote, add(mul(va, MASA[i]), mul(vb, MASA[i + 1])));
  }

  // ---- recibir daño
  // dv: cambio de velocidad. piso: segundos en el suelo (0 = solo se tambalea)
  recibe({ daño = 0, dv = V(), piso = 0, de = null, tipo = 'golpe', en = null, parte = P.PECHO }) {
    if (this.eliminado) return false;
    const j = this.juego;
    if (de && de !== this) { this.ultimoDe = de.i; this.ultimoDeT = 5; }
    const protegido = this.seguroT > 0;
    if (protegido && tipo !== 'explosion' && tipo !== 'pinchos') { dv = mul(dv, 0.35); piso = 0; daño *= 0.4; }
    if (de && de !== this && this.eq >= 0 && de.eq === this.eq) { daño = 0; dv = mul(dv, 0.5); }
    if (de && de !== this && daño > 0) {
      if (de.furiaT > 0) daño *= 1.35; if (de.borracho > 0) daño *= 1.3;
      if ((tipo === 'golpe' || tipo === 'golpazo' || tipo === 'armazo') && de.activo && !de.enPiso) { daño *= 1.3; j.favorA(de, 5); } // pegar en el aire vale más
      gustaGolpe(j, de, tipo);
    }
    this.vida = Math.max(0, this.vida - daño * (j.cfg.daño ?? 1));
    this.sinDaño = 0;
    this.empuja(dv);
    if (piso <= 0 && this.activo) desequilibra(this, dv, tipo === 'golpe' ? 1.15 : 0.8);
    const extra = clampLen(mul(dv, 0.9), 5);
    this.b[parte].applyImpulse(mul(extra, this.b[parte].mass()), true);
    this.tambaleo = Math.min(1, this.tambaleo + 0.35 + daño * 0.015);
    if (this.trepa && (daño > 4 || len(dv) > 2)) this.sueltaManos(0.5);
    if (daño > 0) for (const m of this.manos) if (m.en && m.en.g) this.suelta(m, 0.35);
    if (this.carga && (piso > 0 || daño > 12)) this.sueltaCarga(false);
    j.ev(tipo, en || this.pos(parte), { a: de ? de.i : -1, b: this.i, v: daño });
    if (this.vida <= 0 && !this.ko) this.nocaut(de);
    else if (piso > 0) this.alPiso(piso);
    return true;
  }
  alPiso(t) {
    if (this.ko) return;
    this.muerto = false; this.flojoT = Math.max(this.flojoT, t);
    this.golpe = null; this.cola = null;
    this.sueltaManos(0.3); this.sueltaCarga(false);
    this.juego.pierdeCorona(this);
  }
  nocaut(de) {
    this.koN++;
    this.ko = true;
    this.koT = Math.min(3 + this.koN * 0.5, 5.5);
    this.flojoT = 0; this.golpe = null; this.cola = null;
    this.stats.caidas++;
    if (de && de !== this) { de.stats.ko++; this.juego.favorA(de, 18); }
    this.sueltaManos(0.3); this.sueltaCarga(false); this.tiraArma(false);
    this.juego.ev('nocaut', this.pos(1), { a: de ? de.i : -1, b: this.i });
    this.juego.pierdeCorona(this);
  }

  // quien lanzó y quien voló vuelven a chocarse recién cuando se separaron
  finPendiente() { const p = this.pendiente; if (!p) return; this.pendiente = null; p.o.ignora(0); if (!this.carga) this.ignora(0); }

  // ---- un paso (1/60 s)
  paso(dt) {
    if (this.pendiente && (this.pendiente.t -= dt) <= 0) this.finPendiente();
    const j = this.juego, e = this.in, a = this.antes;
    if (this.eliminado) return;
    const apreto = (k) => e[k] !== a[k];
    const veces = (k) => clamp((e[k] - a[k]) & 255, 0, 4);
    for (const k of ['seguroT', 'aturdido', 'frenoPatada', 'frenoPlancha', 'coyote', 'saltoT', 'lanzadoT', 'comboT', 'ultimoDeT']) if (this[k] > 0) this[k] -= dt;
    this.tambaleo = Math.max(0, this.tambaleo - dt * 1.4);
    this.sinDaño += dt;
    if (!this.ko && this.sinDaño > 4) this.vida = Math.min(100, this.vida + 7 * dt);
    if (this.comboT <= 0) this.combo = 0;
    const forcejea = veces('salto') + veces('nL') + veces('nR') + veces('patada');
    if (e.flojo && j.fase === 'juego' && !this.ko && !this.cargadoPor) { if (this.flojoT <= 0) { this.alPiso(0.15); this.muerto = true; } else this.flojoT = Math.max(this.flojoT, 0.15); } // hacerse el muerto

    // desmayado, en el piso o levantado por alguien
    if (this.ko) {
      this.koT -= dt + forcejea * 0.12;
      if (this.koT <= 0 && !this.cargadoPor) { this.ko = false; this.vida = 60; this.flojoT = 0; this.seguroT = 1.6; this.fuerza = 0; j.ev('despierta', this.pos(1), { b: this.i }); }
      else if (this.koT <= 0) { this.ko = false; this.vida = 45; this.escape = 0.5; }
    } else if (this.flojoT > 0) {
      this.flojoT -= dt + forcejea * 0.05;
      if (this.flojoT <= 0) { this.flojoT = 0; if (!this.muerto) this.seguroT = Math.max(this.seguroT, 0.9); this.muerto = false; this.fuerza = 0; }
    }
    if (this.cargadoPor && !this.ko) {
      this.escape += dt * 0.22 + forcejea * 0.11;
      if (this.escape >= 1) this.cargadoPor.zafan(this);
    }
    const flojo = this.ko || this.flojoT > 0 || !!this.cargadoPor;
    this.fuerza = flojo ? 0 : Math.min(1, this.fuerza + dt * 2.4);
    if (flojo) {
      this.grupos(true);
      this.limites();
      this.antes = { ...e };
      this.buscaPiso();
      this.revisaCaida(dt, true);
      this.trepa = null; this.enPiso = false; Object.assign(this.bal, { f: 0, l: 0, vf: 0, vl: 0 });
      return;
    }
    if (this.fuerza > 0.25) this.grupos(false);
    const bajo = !!this.sube || ((!!e.agachado || this.dobla > 0.15 || this.hunde > 0.2) && !this.trepa);
    if (bajo !== this.bajo) { this.bajo = bajo; this.guarda.setCollisionGroups(bajo ? 0 : grupo(this.bit, B.FIJO | B.COSA)); }

    this.manosYGolpes(dt, e, a);
    this.buscaPiso();
    if (e.usar !== a.usar) j.usar(this);

    const f = this.fuerza * (1 - 0.45 * this.tambaleo);
    this.hunde = Math.max(0, this.hunde - dt * 3.6);
    const colgado = escalar(this, dt);
    if (!colgado) this.moverse(dt, f, e, apreto('salto'));
    this.revisaCaida(dt, false);
    pendula(this, dt); this.pose(dt, f, e);
    this.antes = { ...e };
  }

  // ---- piso: un resorte invisible sostiene la pelvis
  buscaPiso() {
    const { R, w } = this;
    const p = this.pos(0);
    if (!this.bola) this.bola = new R.Ball(0.13);
    const mia = this.carga && this.carga.cosa ? this.carga.cosa.b.handle : -1;
    const mira = (filtro) => w.castShape(p, Q(), V(0, -1, 0), this.bola, 0, 1.6, true, undefined, RAYO_PISO, undefined, undefined, filtro);
    let h = mira((c) => c.parent()?.handle !== mia);
    // caminando, un barril suelto no es un escalón: se lo lleva por delante. Para pararse arriba hay que saltarle encima
    if (h && this.enPiso && h.time_of_impact + 0.13 < ALTO - 0.1) { const c = h.collider.parent(); if (c?.isDynamic() && c.handle !== this.sobre) h = mira((c) => !c.parent()?.isDynamic()); }
    this.sobre = h?.collider.parent()?.handle ?? -1;
    if (h && h.time_of_impact >= 0) {
      const cuerpo = h.collider.parent();
      const d = h.time_of_impact + 0.13;
      this.piso = { d, y: p.y - d, cuerpo, v: cuerpo && !cuerpo.isFixed() ? cuerpo.velocityAtPoint(V(p.x, p.y - d, p.z)) : V(), n: h.normal1 };
    } else this.piso = null;
  }
  moverse(dt, f, e, apretoSalto) {
    const j = this.juego;
    const v = this.vel();
    // se agacha solo para alcanzar lo que está en el piso
    const bajo = this.manos.reduce((x, m) => (m.busca && !m.en ? Math.min(x, m.busca.y) : x), 99);
    const doblar = this.carga ? 0 : clamp((this.pos(1).y - 0.55 - bajo) / 0.6, 0, 1);
    this.dobla = lerp(this.dobla || 0, bajo < 90 ? doblar : 0, 0.18);
    const alto = Math.min(this.enPiso ? altoCadera(this) : ALTO, (e.agachado && !this.carga ? 0.62 : 0.985 - 0.45 * this.dobla) * (1 - 0.42 * smooth(this.hunde)) * ALTO);
    const cerca = this.piso && this.piso.d < (this.enPiso && this.saltoT <= 0 ? ALTO + 0.27 : alto + 0.1);
    const pisa = cerca && this.saltoT <= 0;
    if (pisa && !this.enPiso) { // aterriza
      this.enPiso = true; juntaPies(this);
      if (this.caidaV < -6) { this.bal.vl += (j.azar() < 0.5 ? -1 : 1) * clamp((-this.caidaV - 5) * 0.4, 0.4, 2.2); this.bal.vf += clamp((-this.caidaV - 5) * 0.3, 0.3, 1.8); }
      this.hunde = Math.max(this.hunde, clamp((-this.caidaV - 3) * 0.085, 0, 0.75)); // las rodillas amortiguan
      if (this.caidaV < -4) { j.ev('cae', this.pies(), { b: this.i, v: -this.caidaV }); this.tambaleo = Math.min(1, this.tambaleo + clamp((-this.caidaV - 5) * 0.09, 0, 0.6)); }
    } else if (!pisa) this.enPiso = false;
    if (pisa) { this.coyote = 0.12; this.tPiso += dt; } else this.tPiso = 0;
    if (!pisa) this.caidaV = Math.min(this.caidaV, v.y); else this.caidaV = Math.min(0, v.y);

    if (apretoSalto) this.pide.salto = 0.14;
    this.pide.salto -= dt;
    const plancha = this.golpe && this.golpe.tipo === 'plancha';
    if (this.pide.salto > 0 && this.coyote > 0 && this.saltoT <= 0 && f > 0.5 && !plancha) {
      this.pide.salto = 0; this.coyote = 0; this.saltoT = 0.22; this.enPiso = false;
      const pesado = this.carga ? 0.8 : 1;
      this.empuja(V(0, 6.5 * pesado - v.y + (this.piso ? this.piso.v.y : 0), 0));
      this.bal.vl += j.azar() < 0.5 ? -0.7 : 0.7;
      j.ev('salta', this.pies(), { b: this.i });
      return;
    }
    let dvy = 0;
    if (pisa) {
      const vq = clamp((alto - this.piso.d) * 13, -5, 5.5) + this.piso.v.y;
      dvy = clamp((vq - v.y) * 0.45, -0.9, 1.5) * lerp(0.35, 1, f) + G * dt * lerp(0.5, 1, f);
    }
    const ruedo = j.fase === 'juego' || j.fase === 'fin';
    // para dónde y qué tan rápido
    let mx = e.mx, mz = e.mz; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; } if (!ruedo) mx = mz = 0;
    if (this.borracho > 0) { const a = Math.sin(j.t * 2.1 + this.i) * 0.55, c = Math.cos(a), n = Math.sin(a); [mx, mz] = [mx * c + mz * n, mz * c - mx * n]; }
    this.va = V(mx, 0, mz);
    // correr a fondo: toma envión de a poco, solo para adelante y con las manos libres. En el aire se guarda el que traía
    const puede = e.corre && !e.agachado && ml > 0.5 && !this.carga && !this.golpe && !(this.sujetan > 0) && this.manos.every((m) => !m.en) && mx * Math.sin(this.yaw) + mz * Math.cos(this.yaw) > 0.4 * ml;
    const sv = lenH(sub(v, this.piso ? this.piso.v : V())); // empujando una pared no se corre
    this.corre = !puede || sv < VEL * 0.3 ? Math.max(0, this.corre - dt * 4) : pisa && sv > VEL * 0.6 ? Math.min(1, this.corre + dt * 2.8) : this.corre;
    let vmax = VEL * (1 + CORRE * smooth(this.corre)) * (e.agachado ? 0.5 : 1) * (this.furiaT > 0 ? 1.12 : 1) * (this.apuro || 1);
    if (this.carga) vmax *= this.carga.g ? 0.72 : 0.85; if (this.manos.some((m) => m.en && m.en.g)) vmax *= 0.6; { const c = this.manos.find((m) => m.en && m.en.cosa)?.en.cosa; if (c?.b) vmax *= clamp(1.05 - c.b.mass() * 0.017, 0.55, 1); } if (this.sujetan > 0) vmax *= 0.5; if (this.corona) vmax *= 0.93;
    if (this.golpe && this.golpe.tipo === 'patada') vmax *= 0.25; if (this.golpe && this.golpe.tipo === 'arma') vmax *= 0.7;
    // el cuerpo mira para donde camina; con los brazos estirados, para donde mira la cámara; pegando, para donde pega
    const apunta = e.L || e.R || this.carga || this.apuntaT > 0 || this.manos.some((m) => m.en), yq = this.golpe && this.golpe.yaw != null ? this.golpe.yaw : apunta ? e.yaw : ml > 0.15 ? Math.atan2(mx, mz) : this.yaw, g1 = angDiff(this.yaw, yq), y0 = this.yaw;
    this.yaw += this.golpe ? clamp(g1, -13 * dt, 13 * dt) : clamp(g1 * (1 - Math.exp(-(apunta ? 13 : 10) * dt)), -9.5 * dt, 9.5 * dt);
    this.giroV = lerp(this.giroV, clamp((this.yaw - y0) / dt, -12, 12), 0.15);
    this.apuntaT = Math.max(0, (this.apuntaT || 0) - dt);

    const vp = this.piso && pisa ? this.piso.v : V();
    if (pisa && !plancha) { // con los pies en la tierra
      this.empuja(V(0, dvy, 0));
      let q = mul(this.va, vmax), ac = lenH(this.va) > 0.1 ? 26 : 21;
      const av = this.golpe && this.golpe.av && this.golpe.t < this.golpe.pega ? this.golpe.av : null; if (av) { q = V(q.x * 0.5 + av.x, 0, q.z * 0.5 + av.z); ac = 34; }
      if (lenH(sub(v, vp)) > vmax * 1.35) ac = Math.min(ac, 15); // después de un empujón fuerte no frena en seco: resbala
      if (!camina(this, dt, f, q, ac)) return;
    } else { // en el aire apenas se corrige
      let q = mul(this.va, vmax), ac = lenH(this.va) > 0.1 ? 11 : 1.5; if (plancha) ac = 0;
      // manotazo salvador: en el aire, con las manos apretadas y mirando a un borde, el cuerpo se estira hacia él
      if ((e.L || e.R) && !this.carga && this.caidaV < 0.5 && this.manos.every((m) => !m.en) && ruedo) {
        const b = bordeCerca(this);
        if (b) { q = mul(b, 5.2); ac = 34; dvy += G * dt * 0.6; if (plancha && this.golpe.t > 0.15) this.golpe = null; }
      }
      if (this.lanzadoT > 0) ac = Math.min(ac, 6);
      const dv = clampLen(V(q.x - v.x, 0, q.z - v.z), ac * dt * f);
      this.empuja(V(dv.x, dvy, dv.z)); this.dvPie = dv; hamaca(this, dt);
      if (v.y < -2.5 && !plancha) j.pisotea(this);
    }
    const dv = this.dvPie || V();
    this.incl = V(lerp(this.incl.x, (v.x - vp.x) * 0.036 + dv.x * 0.26, 0.11), 0, lerp(this.incl.z, (v.z - vp.z) * 0.036 + dv.z * 0.26, 0.11));
    this.camina = clamp(Math.hypot(v.x - vp.x, v.z - vp.z) / 3.2, 0, 1);
  }
  // perdió el equilibrio: al piso, para el lado que se iba
  tropieza(d) {
    if (this.flojoT > 0 || this.ko) return;
    const j = this.juego;
    this.empuja(V(d.x * 2.4, 0.4, d.z * 2.4)); this.empuja(mul(d, 1.6), 1);
    j.ev('tropieza', this.pos(1), { b: this.i, a: this.ultimoDeT > 3.5 ? this.ultimoDe : -1, v: Math.abs(dot(d, fwdOf(this.yaw))) < 0.6 ? 0 : dot(d, fwdOf(this.yaw)) > 0 ? 1 : 2 });
    this.stats.caidas++;
    this.alPiso(0.8);
  }
  revisaCaida(dt, flojo) {
    // golpe contra el suelo: se mira el frenazo de la pelvis
    const v = this.vel();
    const freno = v.y - this.velAntes.y;
    if (this.velAntes.y < -9.5 && freno > 5 && !this.cargadoPor) {
      const fuerte = -this.velAntes.y;
      this.recibe({ daño: (fuerte - 8) * 5.5, piso: 0.9, tipo: 'caida', de: this.ultimoDeT > 0 ? this.juego.g[this.ultimoDe] : null, parte: 0 });
    } else if (flojo && this.velAntes.y < -4 && freno > 3) this.juego.ev('cae', this.pos(0), { b: this.i, v: -this.velAntes.y });
    this.velAntes = v;
  }
  // que un muñeco flojo no se doble de formas imposibles
  limites() {
    for (const [h, p, centro, max] of LIMITES) {
      const rp = this.b[p].rotation(), rel = qmul(qinv(centro), qmul(qinv(rp), this.b[h].rotation()));
      const w = Math.abs(rel.w), ang = 2 * Math.acos(Math.min(1, w));
      if (ang <= max) continue;
      const sg = rel.w < 0 ? -1 : 1, s = Math.hypot(rel.x, rel.y, rel.z) || 1;
      const eje = qrot(qmul(rp, centro), V(rel.x * sg / s, rel.y * sg / s, rel.z * sg / s));
      const corr = Math.min((ang - max) * 9, 6);
      const ah = this.b[h].angvel(), ap = this.b[p].angvel();
      const wrel = dot(sub(ah, ap), eje);
      const quita = wrel + corr;
      if (quita <= 0) continue;
      this.b[h].setAngvel(mad(ah, eje, -quita * 0.5), true);
      this.b[p].setAngvel(mad(ap, eje, quita * 0.12), true);
    }
  }

  // ---- manos: toque = golpe, mantener = agarrar
  manosYGolpes(dt, e, a) {
    const j = this.juego;
    const libre = j.fase === 'juego';
    const pideL = e.nL !== a.nL, pideR = e.nR !== a.nR;
    if (libre && !this.carga && !this.trepa) {
      if (pideL) this.pideGolpe(0);
      if (pideR) this.pideGolpe(1);
      if (e.patada !== a.patada && this.frenoPatada <= 0 && !this.golpe && this.fuerza > 0.6) this.empiezaPatada();
      if (e.planchazo !== a.planchazo && this.frenoPlancha <= 0 && this.fuerza > 0.6 && (!this.golpe || this.golpe.tipo === 'puño')) this.empiezaPlancha();
      else if (e.planchazo !== a.planchazo) this.pide.salto = 0.14;
    }
    if (this.golpe) this.sigueGolpe(dt);

    for (const m of this.manos) {
      const quiere = (m.lado ? e.R : e.L) && libre;
      if (m.cansada > 0) m.cansada -= dt;
      if (quiere) m.t += dt; else m.t = 0;
      if (!quiere && m.en) this.suelta(m, 0);
      if (quiere && !m.en && m.cansada <= 0 && m.t > (this.trepa || (!this.enPiso && e.L && e.R) ? 0.02 : 0.1) && !this.carga && !(this.golpe && this.golpe.tipo === 'arma')) this.intentaAgarrar(m);
      if (m.en && m.en.g) this.tironea(m, dt);
      if (m.en && m.en.cosa) this.arrastra(m, dt);
    }
    { const [i, d] = this.manos, a = i.en?.cosa, b = d.en?.cosa; if (!this.carga && ((a && a === b) || (this.arma && a && i.en.t > 0.2))) this.levantaCosa(a); } // con las dos manos (o con la otra ocupada) la levanta
    if (this.carga) this.sigueCarga(dt, e);
    // las dos manos en el mismo rival: levantarlo
    const [i, d] = this.manos;
    if (!this.carga && i.en && d.en && i.en.g && i.en.g === d.en.g) {
      const r = i.en.g;
      this.alza = (this.alza || 0) + dt * (r.activo ? 1.5 : 4.5);
      if (this.alza >= 1 && !r.cargadoPor && !r.trepa) this.levanta(r);
    } else this.alza = 0;
  }
  objetivo(alcance, abre) { // el rival más tentador delante
    let mejor = null, mv = 1e9;
    const yo = this.pos(1), dir = fwdOf(this.in.yaw);
    for (const o of this.juego.g) {
      if (!this.esRival(o) || o.cargadoPor === this) continue;
      const p = o.pos(1), d = distH(p, yo);
      if (d > alcance || Math.abs(p.y - yo.y) > 1.5) continue;
      const cos = d < 0.35 ? 1 : ((p.x - yo.x) * dir.x + (p.z - yo.z) * dir.z) / d;
      if (cos < abre) continue;
      const val = d * (1.6 - cos) + (o.ko ? 1.2 : 0);
      if (val < mv) { mv = val; mejor = o; }
    }
    return mejor;
  }
  yawHacia(o) { const p = o.pos(1), y = this.pos(1); return Math.atan2(p.x - y.x, p.z - y.z); }

  pideGolpe(lado) {
    if (this.fuerza < 0.5) return;
    if (this.golpe) { if (this.golpe.tipo !== 'plancha' && this.golpe.t > this.golpe.fin * 0.35) this.cola = { lado, t: 0.35 }; return; }
    if (lado === 1 && this.arma) this.empiezaArma(); else this.empiezaPuño(lado);
  }
  empiezaPuño(lado) {
    this.bal.vf += 0.7; this.bal.vl += lado ? 0.8 : -0.8; // el envión también te mueve a vos
    this.combo = this.comboT > 0 ? (this.combo % 3) + 1 : 1;
    this.comboT = 0.95;
    const r = this.objetivo(2.3, 0.2);
    const tercero = this.combo === 3;
    this.golpe = { tipo: 'puño', lado, t: 0, ini: tercero ? 0.11 : 0.06, pega: tercero ? 0.27 : 0.19, fin: tercero ? 0.5 : 0.32, r, yaw: r ? this.yawHacia(r) : this.in.yaw, tocados: new Set(), tercero };
    this.apuntaT = 0.7;
  }
  empiezaArma() {
    const a = this.arma.datos, v = a.ritmo; this.bal.vf += 0.12 * a.empuje; this.bal.vl += 0.16 * a.empuje;
    const r = this.objetivo(1.6 + a.largo, 0.1);
    this.golpe = { tipo: 'arma', lado: 1, t: 0, ini: 0.17 / v, pega: 0.47 / v, fin: 0.7 / v, r, yaw: r ? this.yawHacia(r) : this.in.yaw, tocados: new Set() };
    this.apuntaT = 0.9;
    this.juego.ev('zumba', this.puño(1), { b: this.i });
  }
  empiezaPatada() {
    const r = this.objetivo(2, 0.2);
    const lado = this.pie.aire[0] ? 0 : 1; this.pie.aire[lado] = false; this.bal.vf -= 1;
    this.golpe = { tipo: 'patada', lado, t: 0, ini: 0.15, pega: 0.3, fin: 0.62, r, yaw: r ? this.yawHacia(r) : this.in.yaw, tocados: new Set() };
    this.frenoPatada = 0.95;
    this.apuntaT = 0.8;
  }
  empiezaPlancha() {
    const e = this.in;
    const r = this.objetivo(4, 0.55);
    const ml = Math.hypot(e.mx, e.mz), y = r ? this.yawHacia(r) : ml > 0.1 ? Math.atan2(e.mx, e.mz) : e.yaw;
    this.golpe = { tipo: 'plancha', t: 0, ini: 0.02, pega: 0.7, fin: 0.75, yaw: y, tocados: new Set() };
    this.yaw = y;
    this.frenoPlancha = 1.7;
    const v = this.vel(), d = fwdOf(y);
    this.empuja(V(d.x * 8 - v.x * 0.8, (this.coyote > 0 ? 3.6 : 1.6) - Math.min(0, v.y) * 0.5, d.z * 8 - v.z * 0.8));
    this.saltoT = 0.3; this.enPiso = false;
    this.juego.ev('plancha', this.pos(1), { b: this.i });
  }
  sigueGolpe(dt) {
    const g = this.golpe, j = this.juego;
    if (g.tipo === 'arma' && !this.arma) { this.golpe = null; return; } // se la sacaron o se rompió a mitad del golpe
    const antes = g.t; g.t += dt;
    if (this.cola) { this.cola.t -= dt; if (this.cola.t <= 0) this.cola = null; }
    if (g.r && !g.r.eliminado && g.t < g.pega) g.yaw = this.yawHacia(g.r);
    const avanza = g.tipo === 'arma' ? g.ini * 0.4 : g.ini;
    if (g.tipo !== 'plancha' && antes < avanza && g.t >= avanza) { // paso adelante al pegar
      const lejos = g.r ? clamp(distH(g.r.pos(1), this.pos(1)) - 0.75, 0, 1.2) : 0.3;
      const d = fwdOf(g.yaw);
      g.av = mul(d, clamp(lejos * 5.5, 0.4, 4.6)); // se sostiene mientras pega: ver moverse
      if (g.tipo !== 'arma') j.ev('aire', this.pos(1), { b: this.i });
    }
    if (g.t >= g.ini && g.t <= g.pega) this.buscaImpacto(g);
    if (g.tipo === 'plancha') {
      if (g.t > 0.22 && (this.enPiso || g.t > g.pega)) { // terminó de panza
        this.golpe = null;
        this.alPiso(g.tocados.size ? 0.35 : 0.6);
        return;
      }
      return;
    }
    if (g.t >= g.fin - 0.1 && this.cola) { const c = this.cola; this.cola = null; this.golpe = null; this.pideGolpe(c.lado); return; }
    if (g.t >= g.fin) this.golpe = null;
  }
  buscaImpacto(g) {
    const j = this.juego, d = fwdOf(this.yaw);
    let a, b, radio;
    if (g.tipo === 'puño') { a = this.hombro(g.lado); b = mad(this.puño(g.lado), d, 0.14); radio = 0.12; }
    else if (g.tipo === 'arma') { a = this.puño(1); b = this.puntaArma(); radio = 0.16; }
    else if (g.tipo === 'patada') { a = mad(this.pos(0), V(0, -0.1, 0), 1); b = mad(a, d, 1.12); radio = 0.2; }
    else { a = this.pos(0); b = mad(this.pos(1), d, 0.55); radio = 0.22; }
    for (const o of j.g) {
      if (o === this || o.eliminado || g.tocados.has(o) || o.cargadoPor === this) continue;
      let pk = -1, mejor = 9;
      for (const k of [P.CABEZA, P.PECHO, P.PELVIS, P.MUI, P.MUD]) {
        const dd = segDist(o.pos(k), a, b) - RADIO[k] - radio;
        if (dd < Math.min(0, mejor)) { mejor = dd; pk = k; }
      }
      if (pk < 0) continue;
      g.tocados.add(o);
      const h = norm(V(o.pos(1).x - this.pos(1).x, 0, o.pos(1).z - this.pos(1).z));
      const dir = len(h) > 0.5 ? norm(add(mul(h, 0.5), mul(d, 0.6))) : d;
      const cabeza = pk === P.CABEZA ? 1.35 : 1;
      const en = mul(add(b, o.pos(pk)), 0.5);
      this.stats.golpes++;
      if (g.tipo === 'puño') {
        const f = g.tercero;
        o.recibe({ daño: (f ? 15 : 8) * cabeza, dv: V(dir.x * (f ? 6.2 : 2.1), f ? 3.4 : 0.6, dir.z * (f ? 6.2 : 2.1)), piso: f ? 0.75 : 0, de: this, tipo: f ? 'golpazo' : 'golpe', en, parte: pk });
      } else if (g.tipo === 'arma') {
        const w = this.arma?.datos; if (!w) return;
        o.recibe({ daño: w.daño * cabeza, dv: V(dir.x * w.empuje, w.empuje * 0.38, dir.z * w.empuje), piso: w.empuje > 6 ? 0.8 : 0.35, de: this, tipo: 'armazo', en, parte: pk });
        j.gastaArma(this, en);
        if (!this.arma) return;
      } else if (g.tipo === 'patada') {
        // corriendo, en el aire o bamboleando: zancadilla. Agachado: aguanta
        const chueco = o.activo && (!o.enPiso || lenH(o.vel()) > 3.6 || inclinado(o) > 0.3), planta = o.activo && !chueco && o.in.agachado && o.enPiso, k = planta ? 0.45 : chueco ? 1.12 : 1;
        o.recibe({ daño: chueco ? 10 : 7, dv: V(dir.x * 8.6 * k, planta ? 0.6 : 3.3, dir.z * 8.6 * k), piso: planta ? 0 : chueco ? 0.95 : 0.7, de: this, tipo: 'patada', en, parte: pk });
        if (chueco) j.ev('zancadilla', en, { a: this.i, b: o.i });
      } else {
        o.recibe({ daño: 13, dv: V(dir.x * 5.6, 2.8, dir.z * 5.6), piso: 1.05, de: this, tipo: 'golpazo', en, parte: pk });
        this.empuja(V(-dir.x * 3.5, 1, -dir.z * 3.5));
      }
    }
    for (const c of j.cosas) {
      if (!c.b || c.enMano || c.cargada || g.tocados.has(c)) continue;
      const p = c.b.translation();
      if (segDist(p, a, b) > radio + c.radio) continue;
      g.tocados.add(c);
      const h = norm(V(p.x - this.pos(1).x, 0, p.z - this.pos(1).z));
      const k = g.tipo === 'patada' ? 8 : g.tipo === 'arma' ? 5 : 3;
      c.b.setLinvel(V(h.x * k, g.tipo === 'patada' ? 2.8 : 1.4, h.z * k), true);
      c.b.setAngvel(V(h.z * k, 0, -h.x * k), true);
      j.golpeaCosa(c, g.tipo === 'arma' ? 3 : g.tipo === 'patada' ? 1 : 1, this, g.tipo === 'patada');
    }
  }
  puntaArma() {
    const q = this.b[P.ABD].rotation();
    const largo = this.arma ? this.arma.datos.largo : 0.3;
    return add(this.puño(1), qrot(q, V(0, -EMPUÑE.y * largo, EMPUÑE.z * largo)));
  }

  // ---- agarrar
  intentaAgarrar(m) {
    const j = this.juego, h = this.hombro(m.lado), puño = this.puño(m.lado);
    const conArma = m.lado === 1 && this.arma;
    m.busca = null; const pronto = !this.trepa && m.t <= 0.1; // en el aire y con las dos: primero la soga o la pared, para no pasarlas de largo
    // 1) personas
    const dir = this.mira(), fy = fwdOf(this.in.yaw);
    let mejor = null, md = 1.8;
    if (!pronto) for (const o of j.g) {
      if (o === this || o.eliminado || (o.cargadoPor && o.cargadoPor !== this)) continue;
      if (dist(o.pos(1), h) > 2.2) continue;
      for (let k = 0; k < N_PARTES; k++) {
        const p = o.pos(k), v = sub(p, h), d = len(v);
        const tirado = v.y < -0.55 && lenH(v) < 0.95; // está en el piso: hay que agacharse
        const cos = d < 0.2 || (tirado && lenH(v) < 0.3) ? 1 : tirado ? (v.x * fy.x + v.z * fy.z) / lenH(v) : dot(v, norm(V(dir.x, dir.y * 0.4, dir.z))) / d;
        // trepando, la mano libre solo agarra al que está justo adelante
        const val = d - RADIO[k] + (1 - cos) * 0.35 + (k > 6 ? 0.12 : 0) + (k === 1 ? -0.12 : 0) + (o.ko ? -0.1 : 0);
        if (cos > (this.trepa ? 0.8 : 0.25) && (tirado || d - RADIO[k] < 0.92) && val < md) { md = val; mejor = { g: o, k, d }; }
      }
    }
    if (mejor && !conArma) {
      m.busca = mejor.g.pos(mejor.k);
      if (dist(puño, m.busca) < RADIO[mejor.k] + 0.2) {
        m.en = { g: mejor.g, k: mejor.k, local: qrot(qinv(mejor.g.b[mejor.k].rotation()), clampLen(sub(puño, m.busca), RADIO[mejor.k])), t: 0 };
        mejor.g.sujetan++;
        j.ev('agarra', puño, { a: this.i, b: mejor.g.i });
      }
      return;
    }
    // 2) cosas
    let cosa = null; md = 1.32;
    if (!this.trepa && !pronto) for (const c of j.cosas) {
      if (!c.b || c.enMano || c.cargada || c.tipo === 'arma' || c.tipo === 'vino') continue;
      const p = c.b.translation(), v = sub(p, h), d = len(v) - c.radio;
      const f = fwdOf(this.in.yaw), cos = (v.x * f.x + v.z * f.z) / (lenH(v) || 1);
      if (cos > 0.3 && d < md) { md = d; cosa = c; }
    }
    if (cosa && !conArma) {
      // la palma va al costado que le toca
      const p = cosa.b.translation(), f = fwdOf(this.in.yaw), s = (m.lado ? -1 : 1) * cosa.radio * 0.72, q = V(p.x + f.z * s - f.x * cosa.radio * 0.4, p.y, p.z - f.x * s - f.z * cosa.radio * 0.4); m.busca = q;
      if (this.enPiso && !this.trepa && Math.abs(this.in.mx) + Math.abs(this.in.mz) < 0.2) { const lejos = distH(h, p) - cosa.radio - 0.35; if (lejos > 0) this.empuja(mul(f, Math.min(0.32, lejos * 1.6))); } // si no llega, da medio paso
      if (dist(puño, q) < 0.26 || (m.t > 0.3 && dist(puño, p) < cosa.radio + 0.45)) { m.en = { cosa, local: qrot(qinv(cosa.b.rotation()), clampLen(sub(puño, p), cosa.radio)), t: 0 }; j.ev('agarra', puño, { a: this.i, b: -1 }); }
      return;
    }
    // 3) sogas
    const enS = !!this.trepa?.soga, so = this.trepa && !enS ? null : buscaSoga(this, h, enS ? 0.54 : clamp(Math.sin(this.elev) * 0.6, this.enPiso ? -0.1 : 0.12, 0.56) + (m.lado ? 0.12 : 0));
    if (enS) { if (so && so.k === this.trepa.k) { m.en = { soga: so.k, s: so.s, sv: so.s + 0.3, t: 0 }; j.ev('manotazo', so.p, { a: this.i }); } return; } // colgado, la mano libre va más arriba
    if (so) { m.busca = so.p; if (dist(puño, so.p) < 0.3 || m.t > (this.enPiso ? 0.18 : 0.05)) { m.en = { soga: so.k, s: so.s, t: 0 }; j.ev('agarra', so.p, { a: this.i, b: -1 }); } return; }
    // 4) paredes, bordes, vigas, el piso: lo que toque
    agarraMundo(this, m, h, puño);
  }

  // ---- sujetar a alguien con una mano: un elástico entre el puño y el cuerpo
  tironea(m, dt) {
    const en = m.en, o = en.g;
    en.t += dt;
    if (o.eliminado || o.cargadoPor) { this.suelta(m, 0.2); return; }
    const p = this.puño(m.lado), q = o.punto(en.k, en.local), d = sub(p, q), l = len(d);
    if (l > 0.95) { this.suelta(m, 0.4); return; }
    const rel = sub(this.vel(), o.vel());
    const f = clampLen(add(mul(d, 9), mul(rel, 0.35)), 5);
    const kv = o.activo ? 0.1 : 0.16;
    o.empuja(mul(f, kv));
    o.b[en.k].applyImpulse(mul(d, o.b[en.k].mass() * 5), true);
    this.empuja(mul(f, -kv * 0.45));
    if (o.activo) {
      en.zafa = (en.zafa || 0) + dt * 0.33 + (o.in.salto !== o.antes.salto ? 0.2 : 0);
      if (en.zafa > 1) { this.suelta(m, 0.8); this.juego.ev('zafa', q, { a: o.i, b: this.i }); const h = norm(V(-d.x, 0, -d.z)); o.empuja(mul(h, 1.5)); }
    }
  }
  // una cosa agarrada con una mano: la arrastro, y pesa. Lo liviano se alza; lo pesado tironea del brazo
  arrastra(m, dt) {
    const en = m.en, c = en.cosa; en.t += dt; if (!c.b || c.cargada || c.rota || c.enMano || this.carga) { this.suelta(m, 0.1); return; }
    const p = add(c.b.translation(), qrot(c.b.rotation(), en.local)), h = this.hombro(m.lado), q = add(h, mul(this.brazo(), LARGO_BRAZO * 0.92)); if (dist(p, this.puño(m.lado)) > 1) { this.suelta(m, 0.3); return; }
    const M = c.b.mass(), vq = add(clampLen(mul(sub(q, p), 9), 5), this.vel()), vp = c.b.velocityAtPoint(p), J = clampLen(mul(sub(vq, vp), M * 0.3), 7.6); // la fuerza de un brazo
    c.b.applyImpulseAtPoint(J, p, true); this.empuja(mul(J, -0.55 / MASA_TOTAL)); c.lanzadaPor = this.i;
  }
  suelta(m, cansada = 0.15) {
    if (m.en && m.en.g) m.en.g.sujetan = Math.max(0, m.en.g.sujetan - 1);
    m.en = null; m.cansada = Math.max(m.cansada, cansada); m.busca = null;
  }
  sueltaManos(cansada) { if (this.manos) for (const m of this.manos) this.suelta(m, cansada); this.trepa = null; this.sube = null; }

  // ---- levantar y lanzar
  levanta(o) {
    this.sueltaManos(0); this.finPendiente(); o.finPendiente();
    o.golpe = null; o.sueltaManos(0.5); o.sueltaCarga(false);
    o.cargadoPor = this; o.escape = 0; o.trepa = null; o.sube = null;
    this.carga = { g: o, t: 0 };
    o.ignora(this.bit); this.ignora(o.bit); o.grupos(true, true);
    this.juego.pierdeCorona(o);
    this.juego.ev('levanta', this.pos(1), { a: this.i, b: o.i });
  }
  levantaCosa(c) {
    this.sueltaManos(0);
    c.cargada = this; c.b.setGravityScale(0, true);
    c.b.collider(0).setCollisionGroups(grupo(B.COSA, B.FIJO | (TODOS & ~this.bit)));
    this.carga = { cosa: c, t: 0 };
    this.juego.ev('levanta', c.b.translation(), { a: this.i, b: -1 });
  }
  sigueCarga(dt, e) {
    const c = this.carga; c.t += dt;
    const quiere = e.L || e.R;
    // va donde apuntan los brazos: mirando para abajo contra las rodillas, derecho adelante de la cara, para arriba sobre la cabeza
    const v = this.vel(), f = fwdOf(this.yaw), an = this.arcoCarga, hm = this.hombroMedio(this.manos), R = c.g ? 0.62 : 0.42 + c.cosa.radio, sale = smooth(c.t / 0.3), q = add(hm, add(mul(f, Math.cos(an) * R), V(0, Math.sin(an) * R * sale, 0)));
    if (c.g) {
      const o = c.g;
      if (o.eliminado || o.cargadoPor !== this) { this.carga = null; this.ignora(0); return; }
      // va cruzado sobre la cabeza
      const lado = V(f.z, 0, -f.x);
      const partes = [[0, -0.18], [1, 0.2], [2, 0.56], [7, -0.45], [9, -0.45]];
      for (const [k, off] of partes) {
        const b = o.b[k], p = b.translation(), t = mad(q, lado, off), bv = b.linvel();
        const vq = add(clampLen(mul(sub(t, p), 12), 8), v), kk = k < 2 ? 0.36 : k === 2 ? 0.14 : 0.06; // la cabeza y las piernas cuelgan
        b.setLinvel(V(bv.x + (vq.x - bv.x) * kk, bv.y + (vq.y - bv.y) * kk + G * dt, bv.z + (vq.z - bv.z) * kk), true);
      }
      const acostado = limb(mul(lado, -1), V(0, 1, 0)); // columna a lo largo de los hombros del que carga
      o.lleva(0, acostado, 0.25); o.lleva(1, acostado, 0.25);
    } else {
      const b = c.cosa.b;
      if (!c.cosa.b || c.cosa.rota) { this.carga = null; return; }
      const p = b.translation(), bv = b.linvel();
      const vq = add(clampLen(mul(sub(q, p), 11), 8), v), kk = clamp(6.5 / b.mass(), 0.2, 0.5); // cuanto más pesa, más tarda en seguirte
      b.setLinvel(V(bv.x + (vq.x - bv.x) * kk, bv.y + (vq.y - bv.y) * kk, bv.z + (vq.z - bv.z) * kk), true);
      b.setAngvel(mul(b.angvel(), 0.85), true);
    }
    if (!quiere) this.sueltaCarga(true);
  }
  get arcoCarga() { return clamp(this.in.pitch * 1.5 + 0.8, -0.75, 1.42); }
  get altoCarga() { return smooth(clamp((this.in.pitch + 0.62) / 0.42, 0, 1)); }
  zafan(o) {
    this.sueltaCarga(false);
    o.flojoT = 0.15; o.seguroT = 1;
    this.empuja(mul(fwdOf(this.yaw), -2.5));
    this.tambaleo = 1;
    this.juego.ev('zafa', o.pos(1), { a: o.i, b: this.i });
  }
  sueltaCarga(lanza) {
    const c = this.carga;
    if (!c) return;
    this.carga = null;
    const j = this.juego;
    const yaw = this.in.yaw, pit = clamp(this.in.pitch, -0.5, 1);
    const arco = c.g ? 0.32 : 0.1;
    const v = this.vel(), alto = Math.sin(pit + arco), hor = Math.cos(pit + arco), suave = this.in.agachado || this.altoCarga < 0.4, gi = clamp(this.giroV * 0.45, -4, 4); // suave: lo apoya. Girando, sale con más envión
    const blanco = c.cosa && !suave ? this.objetivo(10, 0.93) : null; // ayudita para embocar
    const tiro = (k) => lanza && suave ? V(v.x + Math.sin(yaw) * 0.7, 0.2, v.z + Math.cos(yaw) * 0.7) : lanza && c.t > 0.18 ? V(Math.sin(yaw) * hor * k + v.x * 0.5 + Math.cos(yaw) * gi, alto * k, Math.cos(yaw) * hor * k + v.z * 0.5 - Math.sin(yaw) * gi) : V(v.x, 0.5, v.z);
    if (c.g) {
      const o = c.g;
      o.cargadoPor = null; o.escape = 0;
      this.pendiente = { o, t: 0.35 };
      const t = tiro(10.2);
      if (lanza && suave) { o.ponVel(t); if (!o.ko) o.flojoT = Math.max(o.flojoT, 0.35); }
      else if (lanza) {
        o.ponVel(t); o.lanzadoT = 1.6; o.lanzadoPor = this.i;
        if (!o.ko) o.flojoT = Math.max(o.flojoT, 0.95);
        o.b[1].setAngvel(V((j.azar() - 0.5) * 7, (j.azar() - 0.5) * 9, (j.azar() - 0.5) * 7), true);
        o.ultimoDe = this.i; o.ultimoDeT = 6;
        this.stats.tiradas++; j.favorA(this, 14);
        j.ev('lanza', o.pos(1), { a: this.i, b: o.i });
      }
    } else {
      const k = c.cosa;
      k.cargada = null;
      if (k.b) {
        k.b.setGravityScale(1, true);
        k.b.collider(0).setCollisionGroups(grupo(B.COSA, B.FIJO | B.COSA | (TODOS & ~this.bit)));
        k.reagrupa = 0.4;
        if (lanza) {
          let t = tiro(13);
          if (blanco && c.t > 0.18) { const p = k.b.translation(), q = blanco.pos(1), D = Math.max(0.5, distH(p, q)), T = D / 12.5, bv = blanco.vel(); t = V((q.x - p.x) / T + bv.x * 0.6, (q.y - p.y) / T + 0.5 * G * T, (q.z - p.z) / T + bv.z * 0.6); }
          k.b.setLinvel(t, true); k.b.setAngvel(V(4, 2, 3), true); if (suave) k.b.setAngvel(V(), true); else { k.lanzadaT = 2; k.lanzadaPor = this.i; j.ev('lanza', k.b.translation(), { a: this.i, b: -1 }); if (k.tipo === 'bomba') j.prende(k, 1.5); } }
      }
    }
    if (lanza && !suave) { this.tiroT = 0.3; this.apuntaT = 0.5; }
    for (const m of this.manos) m.cansada = 0.35;
  }
  sueltaTodo() { this.sueltaManos(0); this.sueltaCarga(false); if (this.cargadoPor) this.cargadoPor.sueltaCarga(false); for (const o of this.juego.g || []) if (o !== this && o.manos) for (const m of o.manos) if (m.en && m.en.g === this) o.suelta(m, 0.2); this.sujetan = 0; }
  tiraArma(fuerte) { if (this.arma) this.juego.sueltaArma(this, fuerte); }

  // ---- pose: orientación buscada para cada cuerpo
  pose(dt, f, e) {
    if (this.tiroT > 0) this.tiroT -= dt;
    const Y = qy(this.yaw), fw = fwdOf(this.yaw), de = V(-fw.z, 0, fw.x); // de = su derecha (-X local)
    const g = this.golpe, t = this.juego.t, tr = this.trepa, su = this.sube, pie = this.pie;
    let adelante = clamp(this.incl.x * fw.x + this.incl.z * fw.z, -0.4, 0.5), costado = clamp(this.incl.x * de.x + this.incl.z * de.z, -0.35, 0.35);
    // qué pie va adelante: de ahí salen el giro de hombros y el vaivén de los brazos
    const pp = pie.p, cam = this.enPiso ? this.camina || 0 : 0, sw = clamp(((pp[0].x - pp[1].x) * fw.x + (pp[0].z - pp[1].z) * fw.z) * 1.05, -1, 1) * cam;
    // mareado: dibuja círculos
    adelante += Math.sin(t * 4.1 + this.i) * 0.13 * this.tambaleo + this.bal.f * 0.95 + 0.13 * cam * cam; costado += Math.cos(t * 3.4 + this.i) * 0.13 * this.tambaleo - this.bal.l * 0.95 - pie.vaiven * 0.05 * cam; adelante += 0.16 * this.corre * cam;
    let giro = sw * -0.16, kTorso = 0.3;
    const enc = e.agachado ? 1 : this.dobla || 0; // qué tan encogido está
    if (!tr) adelante += 0.55 * enc + 0.35 * (this.dobla || 0) + 0.3 * smooth(this.hunde);
    if (tr) { adelante = tr.f || 0; costado = tr.l || 0; giro = 0; kTorso = 0.24; }
    if (su) { adelante = 0.85 * Math.sin(Math.PI * clamp(su.u * 1.05, 0, 1)); costado = 0; kTorso = 0.36; }
    if (this.carga) adelante -= 0.2 - 0.1 * this.altoCarga;
    if (this.tiroT > 0) adelante += 0.5;
    const G_ = g ? clamp((g.t - g.ini) / Math.max(0.01, g.pega - g.ini), 0, 1) : 0;
    if (g && g.tipo === 'puño') { const s = g.lado ? 1 : -1; giro = g.t < g.ini ? -0.45 * s : lerp(-0.45, 0.6, smooth(G_ * 1.6)) * s; adelante += g.tercero ? 0.1 : 0.08; kTorso = 0.45; }
    if (g && g.tipo === 'arma') { giro = g.t < g.ini ? -0.7 : lerp(-0.7, 0.75, smooth(G_)); adelante += g.t < g.ini ? -0.1 : 0.25; kTorso = 0.45; }
    if (g && g.tipo === 'patada') { adelante = g.t < g.ini ? 0.1 : -0.5; kTorso = 0.45; }
    if (g && g.tipo === 'plancha') { adelante = 1.35; costado = 0; kTorso = 0.4; }
    const base = qmul(Y, qmul(qx(adelante * 0.55), qz(costado * (tr ? 0.9 : 0.6))));
    const torso = qmul(Y, qmul(qy(giro), qmul(qx(adelante), qz(costado))));
    this.lleva(0, base, kTorso * f);
    this.lleva(1, torso, kTorso * f);
    const mira = clamp(-e.pitch * 0.6, -0.6, 0.6);
    this.lleva(2, qmul(Y, qmul(qy(clamp(angDiff(this.yaw, e.yaw), -1, 1) * 0.6), qx(clamp(adelante * 0.2 + (g && g.tipo === 'plancha' ? -0.2 : mira), -0.7, 0.9)))), 0.28 * f);

    // piernas
    this.rebote = V(); const aire = !this.enPiso;
    for (const l of [0, 1]) {
      const s = l ? -1 : 1, pega = g && g.tipo === 'patada' && l === g.lado, plancha = g && g.tipo === 'plancha';
      if (!aire && !tr && !su && !pega && !plancha) { this.planta(l, f); continue; }
      if (!pega && !plancha) { this.cuelgaPierna(l, f, fw, de, tr, su); continue; }
      let a = 0, r = 0.12, ab = 0.05;
      if (pega) { if (g.t < g.ini) { a = 1.35; r = 1.9; } else if (g.t < g.pega + 0.08) { a = 1.5; r = 0.05; } else { a = 0.6; r = 0.8; } }
      if (plancha) { a = -0.15; r = 0.25; ab = 0.12; }
      const qm = qmul(plancha ? base : qmul(Y, qx(adelante * 0.15)), qmul(qz(ab * s), qx(-a))), k = (pega ? 0.6 : 0.34) * f;
      this.miembro(l ? 9 : 7, qm, qmul(qm, qx(r)), k * 0.8, 15);
    }
    // brazos
    for (const l of [0, 1]) this.poseBrazo(l, f, e, { Y, fw, de, g, G_, cam, sw, aire, t });
    this.empuja(mul(this.rebote, -1 / MASA_TOTAL));
  }
  // sin piso, las piernas cuelgan flojas y se hamacan con el cuerpo; solo se doblan para algo: saltar, abrazar la soga, subir una rodilla al borde
  cuelgaPierna(l, f, fw, de, tr, su) {
    const s = l ? 1 : -1, pen = this.pen, vy = this.vel().y; let a, r, ab = 0.09, k = 0.13, ri = 9, rod = fw;
    if (tr && tr.soga && !su) { // los pies aprietan la soga
      const S = this.juego.sogas[tr.k]; if (S) { const enc = clamp((1.05 - tr.off) / 0.5, 0, 1); this.pierna(l, add(puntoSoga(S, S.L + lerp(0.8, 0.56, enc)), mul(de, s * 0.05)), mad(fw, de, s * 0.9), 0.2 * f, 12); return; }
    }
    if (su) { const u = smooth((su.u - (l ? 0.34 : 0.6)) / 0.42); a = lerp(0.15, l ? 1.35 : 0.95, u); r = lerp(0.4, l ? 2.05 : 1.6, u); k = 0.22; ri = 11; }
    else if (tr) { const m = this.manos[l], sube = m.en && m.en.v < 1 && tr.tira > 0.5 ? Math.sin(m.en.v * Math.PI) : 0, q = tr.tira; // contra la pared las rodillas van para afuera, como una rana
      const x = q * (0.5 + 0.5 * (l ? -1 : 1) * (tr.x || 0)); a = 0.04 + 0.08 * q + 0.5 * x; ab = 0.1 + 0.1 * q + 0.42 * x + 0.2 * sube; r = 0.16 + 0.2 * q + 1.15 * x + 0.2 * sube; rod = mad(fw, de, s * (0.4 * q + 1.3 * x + sube)); }
    else { const sa = clamp(vy / 5, -1, 1), enc = 0.5 + 0.5 * sa; a = 0.1 + 0.42 * enc + (l ? 0.16 : -0.1); r = 0.28 + 0.75 * enc + (l ? 0.2 : 0); k = 0.16; ri = 10; }
    let px = pen.x, pz = pen.z; const ad = px * fw.x + pz * fw.z; if (tr && !su && ad > 0.12) { px -= fw.x * (ad - 0.12); pz -= fw.z * (ad - 0.12); } // contra la pared no hay lugar para hamacarse
    const d = norm(add(V(px, -Math.cos(a), pz), add(mul(fw, Math.sin(a)), mul(de, s * ab)))), q = limb(d, rod);
    this.miembro(l ? 9 : 7, q, qmul(q, qx(r)), k * f, ri);
  }
  // la pierna llega hasta donde está clavado el pie (o hasta donde lo lleva la zancada)
  planta(l, f) {
    const q = this.pie, p = q.p[l], fw = fwdOf(this.yaw), iz = V(fw.z, 0, -fw.x); // agachado: rodillas para afuera
    this.pierna(l, V(p.x, p.y + q.alza[l], p.z), mad(fw, iz, (l ? -1 : 1) * (this.in.agachado ? 0.7 : 0.1)), 0.55 * f, 24);
  }
  pierna(l, p, ro, k, ritmo) {
    const b = l ? 9 : 7, c = this.punto(P.PELVIS, CADERA[l]), v = sub(p, c);
    const d = clamp(len(v), 0.3, (MUSLO + PANTORRILLA) * 0.997), dir = norm(v);
    const al = Math.acos(clamp((MUSLO * MUSLO + d * d - PANTORRILLA * PANTORRILLA) / (2 * MUSLO * d), -1, 1)), fl = Math.PI - Math.acos(clamp((MUSLO * MUSLO + PANTORRILLA * PANTORRILLA - d * d) / (2 * MUSLO * PANTORRILLA), -1, 1));
    let u = mad(ro, dir, -dot(ro, dir)); u = len(u) > 1e-3 ? norm(u) : fwdOf(this.yaw);
    const m = limb(norm(add(mul(dir, Math.cos(al)), mul(u, Math.sin(al)))), u);
    this.miembro(b, m, qmul(m, qx(fl)), k, ritmo);
  }
  // orienta brazo y antebrazo para que el puño llegue a un punto
  alcanza(l, punto, k, dobla, tiron = 0, clavada = false) {
    const h = this.hombro(l), v = sub(punto, h);
    const d = clamp(len(v), 0.12, LARGO_BRAZO * 0.995), dir = norm(v);
    const cosA = clamp((BRAZO * BRAZO + d * d - ANTEB * ANTEB) / (2 * BRAZO * d), -1, 1), al = Math.acos(cosA);
    const cosC = clamp((BRAZO * BRAZO + ANTEB * ANTEB - d * d) / (2 * BRAZO * ANTEB), -1, 1), fl = Math.PI - Math.acos(cosC);
    let u = mad(dobla, dir, -dot(dobla, dir)); u = len(u) > 1e-3 ? norm(u) : V(0, 1, 0);
    const br = norm(add(mul(dir, Math.cos(al)), mul(u, -Math.sin(al))));
    const q = limb(br, u);
    this.miembro(l ? 5 : 3, q, qmul(q, qx(-fl)), k * 0.8, 20);
    if (tiron) { // además lleva el puño en línea recta
      const b = this.b[l ? 6 : 4], bv = b.linvel(), t = d < LARGO_BRAZO * 0.99 ? punto : add(h, mul(dir, LARGO_BRAZO));
      const vq = add(clampLen(mul(sub(t, this.puño(l)), 22), 13), clavada ? V() : this.vel());
      b.setLinvel(V(lerp(bv.x, vq.x, tiron), lerp(bv.y, vq.y, tiron), lerp(bv.z, vq.z, tiron)), true);
    }
  }
  poseBrazo(l, f, e, c) {
    const { fw, de, g, G_, cam, sw, aire, t } = c;
    const s = l ? 1 : -1, m = this.manos[l], pe = this.pos(1), hom = this.hombro(l);
    const arriba = V(0, 1, 0), dentro = mul(de, -s);
    if (this.carga) {
      const c = this.carga, o = c.g ? c.g.pos(l ? 1 : 0) : c.cosa.b ? c.cosa.b.translation() : pe, an = c.g ? 0.05 : Math.min(0.26, c.cosa.radio * 0.8), arr = this.arcoCarga > 0.9, p = add(add(o, mul(de, s * an)), add(mul(fw, arr ? 0 : -0.12), V(0, arr ? -0.14 : -0.06, 0)));
      this.alcanza(l, p, 0.5 * f, arr ? add(fw, mul(dentro, 0.4)) : add(mul(de, s * 0.6), V(0, -0.4, 0)), 0.2);
      return;
    }
    if (this.tiroT > 0) { this.alcanza(l, add(hom, add(mul(fw, 0.6), V(0, 0.1, 0))), 0.5 * f, arriba); return; }
    if (g && g.tipo === 'puño' && g.lado === l) {
      if (g.t < g.ini) this.alcanza(l, add(hom, add(mul(fw, -0.12), add(mul(de, s * 0.16), V(0, g.tercero ? -0.3 : -0.12, 0)))), 0.6 * f, arriba, 0.5);
      else if (g.t < g.pega + 0.05) {
        const o = g.r && !g.r.eliminado ? g.r.pos(g.tercero ? 2 : 1) : null;
        let q = o && dist(o, hom) < 1.7 ? mad(o, V(0, 0.08, 0), 1) : add(hom, mul(this.mira(), 0.7));
        if (g.tercero) q = V(q.x, q.y + 0.1 * G_, q.z);
        this.alcanza(l, q, 0.6, arriba, 0.6);
      } else this.guardia(l, f, c);
      return;
    }
    if (g && g.tipo === 'arma' && l === 1) {
      if (g.t < g.ini) this.alcanza(l, add(hom, add(mul(fw, -0.18), add(mul(de, 0.22), V(0, 0.42, 0)))), 0.5 * f, add(fw, arriba), 0.4);
      else {
        const k = smooth(G_ * 1.5);
        this.alcanza(l, add(hom, add(mul(fw, lerp(0.1, 0.55, k)), add(mul(de, lerp(0.3, -0.35, k)), V(0, lerp(0.42, -0.2, k), 0)))), 0.7 * f, add(fw, arriba), 0.5);
      }
      return;
    }
    if (g && g.tipo === 'plancha') { this.alcanza(l, add(hom, add(mul(fw, 0.62), mul(de, s * 0.05))), 0.4 * f, arriba); return; }
    if (m.en && m.en.soga != null) { this.alcanza(l, add(puntoSoga(this.juego.sogas[m.en.soga], m.en.sv ?? m.en.s), mul(fw, -0.22 * Math.sin(Math.PI * clamp(Math.abs((m.en.sv ?? m.en.s) - m.en.s) / 0.58, 0, 1)))), 0.65, add(mul(de, s * 0.6), V(0, -0.2, 0)), 0.4); return; }
    if (m.en && m.en.n) { this.alcanza(l, dondeMano(m.en), 0.6, add(mul(de, s * 0.55), V(0, this.sube ? 0.3 : -0.35, 0)), 0.45, !m.en.muro); return; }
    if (m.en && m.en.g) { this.alcanza(l, m.en.g.punto(m.en.k, m.en.local), 0.5 * f, add(mul(de, s * 0.6), V(0, -0.3, 0)), 0.3); return; }
    if (m.en && m.en.cosa && m.en.cosa.b) { this.alcanza(l, add(m.en.cosa.b.translation(), qrot(m.en.cosa.b.rotation(), m.en.local)), 0.5 * f, add(mul(de, s * 0.6), V(0, -0.3, 0)), 0.3); return; }
    if ((l ? e.R : e.L) && this.juego.fase === 'juego') { // estirado buscando qué agarrar
      const q = m.busca || add(hom, mul(this.brazo(), 0.62));
      this.alcanza(l, q, (m.busca ? 0.45 : 0.28) * f, add(mul(de, s * 0.5), V(0, -0.4, 0)), m.busca ? 0.3 : 0.08);
      return;
    }
    if (this.trepa && !this.sube && !m.en && (this.trepa.soga ? this.in.pitch > 0.2 : this.trepa.tira > 0.5)) { this.alcanza(l, add(hom, add(mul(fw, 0.16), V(0, 0.58, 0))), 0.42 * f, add(mul(de, s * 0.6), V(0, -0.2, 0)), 0.3); return; } // colgado de la otra: se estira para arriba
    if (this.sube) { this.alcanza(l, V(hom.x + fw.x * 0.2, this.sube.y + 0.05, hom.z + fw.z * 0.2), 0.4 * f, arriba); return; }
    if (aire && this.caidaV < -8) { this.alcanza(l, add(hom, add(mul(de, s * 0.34), add(V(0, 0.42 + Math.sin(t * 7 + l * 2) * 0.1, 0), mul(fw, Math.cos(t * 6 + l * 3) * 0.12)))), 0.16 * f, arriba); return; } // cae de muy alto: los brazos quedan arriba
    if (this.apuntaT > 0 || g || (l === 1 && this.arma)) { this.guardia(l, f, c); return; }
    // a punto de caerse: molinetes con los brazos
    const inc = inclinado(this);
    if (!aire && inc > 0.45) { const w = t * 9.5 + l * 2.4, k = Math.min(1, (inc - 0.45) * 4); this.alcanza(l, add(hom, add(mul(de, s * (0.42 + 0.1 * k)), add(V(0, 0.12 + Math.sin(w) * 0.32 * k, 0), mul(fw, Math.cos(w) * 0.32 * k)))), 0.26 * f, arriba); return; }
    // sueltos: cuelgan, acompañan el paso y llegan tarde a todo. En el aire flotan un poco
    const pen = this.pen, flota = aire ? clamp(0.25 - this.vel().y * 0.11, 0.1, 1.1) : 0, bal = -sw * (l ? -1 : 1) * (0.75 + 0.45 * this.corre), sep = 0.17 + 0.05 * cam + flota * 0.8 + inc * 0.9 + this.tambaleo * 0.4;
    const d = norm(add(V(pen.x * 0.8, -1 + flota * 0.55, pen.z * 0.8), add(mul(de, s * sep), mul(fw, bal - 0.03)))), q = limb(d, add(fw, mul(dentro, 0.3)));
    this.miembro(l ? 5 : 3, q, qmul(q, qx(-0.3 - 0.75 * cam - Math.max(0, bal) * 0.5 - flota * 0.2)), 0.16 * f, 11);
  }
  guardia(l, f, { fw, de }) {
    const s = l ? 1 : -1, hom = this.hombro(l);
    const armada = l === 1 && this.arma;
    this.alcanza(l, add(hom, add(mul(fw, armada ? 0.3 : 0.32), add(mul(de, s * (armada ? 0.12 : -0.02)), V(0, armada ? -0.12 : 0.02, 0)))), 0.3 * f, add(V(0, 1, 0), mul(de, -s * 0.2)));
  }
}

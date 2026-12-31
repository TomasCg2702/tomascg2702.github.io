// La partida. Quien crea la sala hace toda la física y manda fotos; los invitados mandan sus teclas y dibujan lo que llega.
// Es el mismo esquema que Autogol: relevos públicos para encontrarse, y después conexión directa y cifrada.
import { Juego } from './sim/juego.js';
import { entradaVacia } from './sim/gladiador.js';
import { MAPAS, JUEGOS } from './sim/mapas.js';
import { METAS } from './sim/modos.js';
import { nuevoTorneo, reparte, ultimoJuego } from './torneo.js';
import { saca, empaca, abre, mezcla } from './foto.js';
import { Canal } from './red/canal.js';
import { Directo } from './red/directo.js';
import { Latido } from './red/latido.js';
import { aBase64, deBase64, nuevoId } from './red/codigos.js';

export const VERSION = 6, LUGARES = 6;
export const COLORES = [0xd8342c, 0x2f6fe0, 0x35a853, 0xf2b01e, 0x9b4fd6, 0xf07a24], EQUIPOS = [0xd8342c, 0x2f6fe0];
const BOTS = ['Brutus', 'Maximus', 'Cátulo', 'Flavio', 'Nerón', 'Gluteus', 'Craso', 'Tiberio', 'Panzus', 'Espartaco', 'Domicio', 'Rufo'];
const SIN_SENAL = 2600, PASO = 1 / 60;
const SUCESOS = ['golpe', 'golpazo', 'patada', 'armazo', 'caida', 'barra', 'pinchos', 'quemado', 'nocaut', 'despierta', 'cae', 'salta', 'aire', 'zumba', 'plancha', 'agarra', 'zafa', 'manotazo', 'resbala', 'subio', 'levanta', 'lanza', 'toma', 'metal', 'madera', 'rompe', 'mecha', 'bum', 'seRompeArma', 'corona', 'coronaCae', 'coronaVuelve', 'punto', 'victoria', 'ronda', 'cuenta', 'tic', 'empieza', 'lava', 'vuelve', 'regalo', 'pinchosAviso', 'pinchosSalen', 'catapulta', 'tiembla', 'cayoBaldosa', 'tropieza', 'patina', 'pisoton', 'zancadilla', 'tronco', 'troncoAviso', 'troncoSale', 'saltaTronco', 'sismoAviso', 'sismo', 'aguanto', 'prende', 'arde', 'bebe', 'furia', 'cesar', 'campana', 'lavaSube', 'tonel', 'columna', 'sogaArde', 'sogaCorta', 'cofre', 'entrega', 'pasaBomba', 'exploto'];
const ahora = () => performance.now(), c2 = (x) => Math.round((x || 0) * 100) / 100;
const cierraEv = (e) => [SUCESOS.indexOf(e.k), c2(e.x), c2(e.y), c2(e.z), e.a ?? -1, e.b ?? -1, c2(e.v)], abreEv = (l) => ({ k: SUCESOS[l[0]], x: l[1], y: l[2], z: l[3], a: l[4], b: l[5], v: l[6] });
const nombre = (s) => String(s || '').replace(/[<>&"'`]/g, '').trim().slice(0, 14) || 'Gladiador';
export const cfgSana = (c = {}) => { const mapa = MAPAS[c.mapa] || c.mapa === 'azar' ? c.mapa : 'torneo', n = (x, a, b, d) => (Number.isFinite(+x) ? Math.max(a, Math.min(b, Math.round(+x))) : d); return { mapa, total: n(c.total, 2, LUGARES, 4), nivel: n(c.nivel, 0, 2, 1), equipos: !!c.equipos, corto: !!c.corto }; };

// ---- teclas: 16 bytes. Para dónde camina va en dos bytes. Los golpes van como contadores, así que perder un paquete no pierde nada
const TECLAS = ['L', 'R', 'agachado', 'flojo', 'corre'], TOQUES = ['nL', 'nR', 'salto', 'patada', 'planchazo', 'usar'];
function empacaEntrada(e, n) { const b = new ArrayBuffer(16), v = new DataView(b); v.setUint8(0, 2); v.setUint16(1, n); v.setInt16(3, Math.round(Math.atan2(Math.sin(e.yaw), Math.cos(e.yaw)) * 10000)); v.setInt16(5, Math.round(e.pitch * 10000)); v.setUint8(7, TECLAS.reduce((n, k, i) => n | (e[k] ? 1 << i : 0), 0)); TOQUES.forEach((k, i) => v.setUint8(8 + i, e[k])); v.setInt8(14, Math.round(e.mx * 127)); v.setInt8(15, Math.round(e.mz * 127)); return b; }
function abreEntrada(b, e) { const v = new DataView(b), f = v.getUint8(7); e.yaw = v.getInt16(3) / 10000; e.pitch = v.getInt16(5) / 10000; TECLAS.forEach((k, i) => { e[k] = !!(f & (1 << i)); }); TOQUES.forEach((k, i) => { e[k] = v.getUint8(8 + i); }); e.mx = v.getInt8(14) / 127; e.mz = v.getInt8(15) / 127; return e; }

class Base {
  constructor(o) { Object.assign(this, o); this.nom = nombre(this.nom); this.id = nuevoId(); this.sucesos = []; this.gente = null; this.n = 0; this.yo = 0; this.anda = 0; }
  avisa(t) { this.alAvisar?.(t); }
}

export class Anfitrion extends Base {
  // R: Rapier ya cargado. codigo: si es en línea
  constructor(o) {
    super(o); this.soyAnfitrion = true; this.cfg = cfgSana(this.cfg); this.personas = [{ id: this.id, nom: this.nom, eq: 0 }]; this.con = {}; this.ticks = 0; this.sobra = 0; this.lote = [];
    if (this.codigo) { this.canal = new Canal(this.codigo, this.id, (m) => this.llega(m), (n) => { this.anda = n; this.alCambiar?.(); }); this.lat = Latido.cada(1000, () => this.segundo()); }
  }
  get enSala() { return !this.j; }
  ponCfg(c) { this.cfg = cfgSana({ ...this.cfg, ...c }); this.mandaSala(); }
  ponEquipo(id, eq) { const p = this.personas.find((x) => x.id === id); if (p) { p.eq = eq ? 1 : 0; this.mandaSala(); } }
  // ---- armar y terminar
  empieza(entrena) {
    const c = this.cfg, total = Math.max(c.total, this.personas.length, 2), nb = [...BOTS].sort(() => Math.random() - 0.5), gente = this.personas.map((p) => ({ id: p.id, nom: p.nom, bot: false, eq: p.eq })), cuenta = [0, 0]; gente.forEach((g) => cuenta[g.eq]++);
    while (gente.length < (entrena ? 2 : total)) { const eq = cuenta[0] <= cuenta[1] ? 0 : 1; cuenta[eq]++; gente.push({ id: null, nom: entrena ? 'Muñeco' : nb[gente.length], bot: !entrena, nivel: c.nivel, eq }); }
    if (c.equipos && (!cuenta[0] || !cuenta[1])) { gente[gente.length - 1].eq = cuenta[0] ? 1 : 0; }
    gente.forEach((g, i) => { if (!c.equipos) g.eq = -1; g.color = c.equipos ? EQUIPOS[g.eq] : COLORES[i]; });
    this.gente = gente; this.yo = gente.findIndex((g) => g.id === this.id); this.entrena = entrena;
    this.torneo = c.mapa === 'torneo' && !entrena ? nuevoTorneo(c.corto ? 4 : JUEGOS.length, gente.length) : null; const otros = JUEGOS.filter((x) => x !== this.mapa);
    this.juega(this.torneo ? this.torneo.lista[0] : MAPAS[c.mapa] ? c.mapa : otros[Math.floor(Math.random() * otros.length)]);
  }
  // el que sigue en el torneo
  sigue() { const T = this.torneo; if (!T || !T.gano || ultimoJuego(T)) return; T.i++; T.gano = null; this.juega(T.lista[T.i]); }
  juega(mapa) {
    const c = this.cfg, M = METAS[mapa][this.torneo ? 'torneo' : c.corto ? 'corto' : 'largo'], ent = this.entrena; this.corta(); this.mapa = mapa; this.n = (this.n + 1) & 255; this.meta = ent ? 999 : M.meta; this.tiempo = ent ? 1e6 : M.tiempo;
    this.j = new Juego(this.R, { mapa, meta: this.meta, tiempo: this.tiempo, intro: ent ? 0 : 5.4, semilla: (Math.random() * 1e9) | 0 }, this.gente);
    this.gente.forEach((p, i) => { if (p.mudo) { this.j.g[i].bot = true; this.j.g[i].nivel = 1; } });
    this.f0 = this.f1 = saca(this.j); this.sobra = 0; this.base = false; this.aTodos(this.msgEmpieza()); this.mandaSala(); this.alEmpezar?.();
  }
  corta() { if (this.j) { this.j.destruye(); this.j = null; } this.f0 = this.f1 = null; this.lote.length = 0; }
  alaSala() { this.corta(); this.gente = null; this.torneo = null; this.aTodos({ t: 'sala', ...this.estado(), v: VERSION }); this.alCambiar?.(); }
  msgEmpieza() { return { t: 'empieza', v: VERSION, n: this.n, mapa: this.mapa, meta: this.meta, tiempo: this.tiempo, torneo: this.torneo, gente: this.gente.map(({ id, nom, bot, eq, color }) => ({ id, nom, bot, eq, color })) }; }

  // ---- tiempo
  avanza(dt, entrada) {
    if (!this.j) return; this.sobra = Math.min(this.sobra + dt, 0.25); let k = 0;
    while (this.sobra >= PASO && k++ < 15) { this.sobra -= PASO; this.tic(entrada); }
  }
  tic(entrada) {
    const j = this.j, t = ahora(); this.ticks++;
    this.gente.forEach((p, i) => { const g = j.g[i]; if (!p.id) return; if (p.id === this.id) { if (!this.base) { this.base = true; Object.assign(g.antes, entrada); } Object.assign(g.in, entrada); return; } const c = this.con[p.id]; if (!c) return; const mudo = t - c.oyo > SIN_SENAL; if (mudo !== !!p.mudo) { p.mudo = mudo; g.bot = mudo; g.nivel = 1; this.alCambiar?.(); } if (!mudo) Object.assign(g.in, c.e); });
    j.paso(); for (const e of j.eventos) { this.sucesos.push(e); if (this.canal) this.lote.push(cierraEv(e)); } j.eventos.length = 0; this.f0 = this.f1; this.f1 = saca(j); if (this.canal) this.manda();
    const T = this.torneo; if (T && j.fase === 'fin') { if (!T.gano) { reparte(T, j); this.sigueT = 11; this.aTodos({ t: 'torneo', n: this.n, torneo: T }); this.alTorneo?.(); } else if ((this.sigueT -= PASO) <= 0) this.sigue(); }
  }
  foto() { return this.f1 && mezcla(this.f0, this.f1, this.sobra / PASO); }
  // ---- red
  manda() {
    const inv = this.personas.filter((p) => p.id !== this.id); if (!inv.length) { this.lote.length = 0; return; } let b = null;
    if (this.ticks % 2 === 0 && this.lote.length) { const l = this.lote.splice(0); for (const p of inv) { const c = this.con[p.id]; if (!c) continue; if (!(c.rtc?.ok && c.rtc.decir({ t: 'ev', n: this.n, k: this.j.t, e: l }))) (c.lote ||= []).push(...l.filter((x) => !['aire', 'salta', 'pinchosAviso', 'pinchosSalen', 'manotazo'].includes(SUCESOS[x[0]]))); } }
    for (const p of inv) { const c = this.con[p.id]; if (!c) continue; const dir = c.rtc?.ok; if (this.ticks % (dir ? 2 : 8)) continue; if (!b) { b = empaca(this.f1, 4); const v = new DataView(b); v.setUint8(0, 1); v.setUint8(1, this.n); } new DataView(b).setUint16(2, c.sec || 0); if (dir) c.rtc.mandar(b.slice(0)); else this.canal.mandar({ t: 'bin', b: aBase64(b), p: p.id, e: c.lote?.splice(0) }, true); }
  }
  estado() { return { anf: this.id, cfg: this.cfg, gente: this.personas.map(({ id, nom, eq }) => ({ id, nom, eq, dir: !!this.con[id]?.rtc?.ok })), juega: !!this.j }; }
  mandaSala() { this.aTodos({ t: 'sala', v: VERSION, ...this.estado() }); this.alCambiar?.(); }
  aTodos(m) { if (!this.canal) return; let falta = false; for (const p of this.personas) if (p.id !== this.id && !this.con[p.id]?.rtc?.decir(m)) falta = true; if (falta) this.canal.mandar(m); }
  a(id, m) { if (!this.con[id]?.rtc?.decir(m)) this.canal.mandar({ ...m, p: id }); }
  segundo() { const t = ahora(); for (const p of [...this.personas]) { const c = this.con[p.id]; if (p.id !== this.id && c && t - c.oyo > (this.j ? 25000 : 16000)) this.seFue(p.id); } }
  seFue(id) { const i = this.personas.findIndex((p) => p.id === id); if (i < 0) return; const [p] = this.personas.splice(i, 1); this.con[id]?.rtc?.cerrar(); delete this.con[id]; const g = this.gente?.findIndex((x) => x.id === id) ?? -1; if (g >= 0) { Object.assign(this.gente[g], { id: null, bot: true, mudo: false, nom: p.nom + ' (bot)' }); this.j.g[g].bot = true; this.j.g[g].nivel = this.cfg.nivel; this.aTodos({ ...this.msgEmpieza(), t: 'gente' }); } this.avisa(p.nom + ' se fue'); this.mandaSala(); }
  llega(m) {
    if (m.t === 'hola') { this.entra(m); return; } const c = this.con[m.d]; if (!c) return; c.oyo = ahora();
    if (m.t === 'of') this.atiende(c, m); else if (m.t === 'bin') this.tecla(c, deBase64(m.b).buffer); else this.pedido(c, m);
  }
  entra(m) {
    if (m.v !== VERSION) { this.canal.mandar({ t: 'no', por: 'version', p: m.d }); return; } let p = this.personas.find((x) => x.id === m.d);
    if (!p) { if (this.personas.length >= LUGARES) { this.canal.mandar({ t: 'no', por: 'llena', p: m.d }); return; } p = { id: m.d, nom: nombre(m.nom), eq: this.personas.filter((x) => x.eq).length * 2 < this.personas.length ? 1 : 0 }; this.personas.push(p); this.con[m.d] = { id: m.d, e: entradaVacia(), sec: 0, oyo: ahora() }; this.avisa(p.nom + ' entró');
      if (this.j) { const k = this.gente.findIndex((g) => !g.id && g.bot); if (k >= 0) { Object.assign(this.gente[k], { id: p.id, nom: p.nom, bot: false }); this.j.g[k].bot = false; this.con[m.d].e = { ...this.j.g[k].in }; this.con[m.d].base = true; } this.aTodos({ ...this.msgEmpieza(), t: 'gente' }); } this.mandaSala(); }
    this.con[m.d].oyo = ahora(); this.canal.mandar({ t: 'sala', v: VERSION, ...this.estado(), p: m.d }); if (this.j) this.canal.mandar({ ...this.msgEmpieza(), p: m.d });
  }
  async atiende(c, m) {
    if (typeof RTCPeerConnection === 'undefined' || c.k === m.k) return; c.k = m.k; c.rtc?.cerrar(); const rtc = (c.rtc = new Directo({ bin: (b) => { c.oyo = ahora(); this.tecla(c, b); }, obj: (o) => { c.oyo = ahora(); this.pedido(c, o); }, est: () => { if (c.rtc === rtc) this.mandaSala(); } }));
    try { const sdp = await rtc.responde(m.sdp); if (c.rtc === rtc) this.canal.mandar({ t: 'an', k: m.k, sdp, p: c.id }); } catch { rtc.cerrar(); }
  }
  tecla(c, b) { if (b.byteLength !== 16) return; const v = new DataView(b); if (v.getUint8(0) !== 2) return; const s = v.getUint16(1), d = (s - (c.sec || 0) + 65536) & 65535; if (c.sec && d > 32768) return; c.sec = s; abreEntrada(b, c.e); const i = this.gente?.findIndex((g) => g.id === c.id) ?? -1; if (i >= 0 && c.nAnt !== this.n) { c.nAnt = this.n; Object.assign(this.j.g[i].antes, c.e); } }
  pedido(c, m) { if (m.t === 'eq') this.ponEquipo(c.id, m.eq); else if (m.t === 'chau') this.seFue(c.id); }
  salir() { this.corta(); if (this.canal) { this.aTodos({ t: 'no', por: 'cerro' }); this.canal.mandar({ t: 'no', por: 'cerro' }); Latido.no(this.lat); setTimeout(() => { Object.values(this.con).forEach((c) => c.rtc?.cerrar()); this.canal.cerrar(); }, 700); } }
}

export class Invitado extends Base {
  constructor(o) {
    super(o); this.cfg = cfgSana(); this.personas = []; this.sec = 1; this.buf = []; this.evs = []; this.des = null; this.vibra = 0.02; this.t0 = ahora(); this.oyo = 0; this.s = 0; this.intentos = 0; this.ping = 0; this.mando = new Map(); this.ultEnv = 0; this.yo = -1;
    this.canal = new Canal(this.codigo, this.id, (m) => this.llega(m), (n) => { this.anda = n; this.saluda(); this.alCambiar?.(); }); this.lat = Latido.cada(1000, () => this.segundo());
  }
  get enSala() { return !this.gente; }
  get directo() { return !!this.rtc?.ok; }
  saluda() { if (!this.motivo && !this.fin) this.canal.mandar({ t: 'hola', v: VERSION, nom: this.nom }); }
  segundo() { if (this.motivo) return; this.s++; const t = ahora(); if (this.s % (!this.anf ? 2 : this.directo ? 10 : 4) === 0) this.saluda(); if (this.anf && !this.directo && (!this.rtc || t - this.tRtc > (this.intentos < 4 ? 11000 : 30000))) this.conecta(); const antes = this.perdido; this.perdido = t - Math.max(this.oyo, this.t0) > (this.anf ? 7000 : 12000); if (antes !== this.perdido) this.alCambiar?.(); }
  async conecta() {
    if (typeof RTCPeerConnection === 'undefined') return; this.rtc?.cerrar(); this.tRtc = ahora(); this.intentos++; const k = (this.oferta = nuevoId()), rtc = (this.rtc = new Directo({ bin: (b) => this.llegaFoto(b), obj: (m) => this.llega({ ...m, d: this.anf }), est: (ok) => { if (this.rtc !== rtc) return; if (!ok) this.rtc = null; else this.des = null; this.alCambiar?.(); } }));
    try { const sdp = await rtc.ofrece(); if (this.rtc === rtc) this.canal.mandar({ t: 'of', k, sdp, p: this.anf }); } catch { rtc.cerrar(); this.rtc = null; }
  }
  llega(m) {
    if (this.fin || (this.anf && m.d !== this.anf)) return;
    if (m.t === 'no') { this.motivo = m.por; this.rtc?.cerrar(); this.alCambiar?.(); return; } if (m.t === 'an') { if (m.k === this.oferta) this.rtc?.acepta(m.sdp).catch(() => {}); return; }
    if (m.t === 'sala') { if (m.v !== VERSION) { this.motivo = 'version'; this.alCambiar?.(); return; } if (m.anf !== m.d) return; const nuevo = !this.anf; this.anf = m.anf; this.oyo = ahora(); this.cfg = cfgSana(m.cfg); this.personas = m.gente.map((p) => ({ ...p, nom: nombre(p.nom) })); if (!m.juega && this.gente) { this.gente = null; this.buf = []; this.evs = []; } if (nuevo) this.conecta(); this.alCambiar?.(); return; }
    if (!this.anf) return; this.oyo = ahora();
    if (m.t === 'empieza' || m.t === 'gente') { const otra = m.n !== this.n || !this.gente; this.gente = m.gente.map((g) => ({ ...g, nom: nombre(g.nom), color: g.color & 0xffffff })); this.yo = this.gente.findIndex((g) => g.id === this.id); this.mapa = MAPAS[m.mapa] ? m.mapa : 'torre'; this.meta = m.meta; this.tiempo = m.tiempo; this.torneo = m.torneo || null; if (otra) { this.n = m.n; this.buf = []; this.evs = []; this.des = null; this.alEmpezar?.(); } this.alCambiar?.(); } else if (m.t === 'torneo') { if (m.n === this.n) { this.torneo = m.torneo; this.alTorneo?.(); } } else if (m.t === 'ev') { if (m.n === this.n) this.evs.push([m.k, m.e]); } else if (m.t === 'bin') { const b = deBase64(m.b).buffer; if (m.e?.length) this.evs.push([0, m.e]); this.llegaFoto(b); }
  }
  llegaFoto(b) {
    const v = new DataView(b); if (v.getUint8(0) !== 1 || v.getUint8(1) !== this.n || !this.gente) return; const t = ahora(), en = this.mando.get(v.getUint16(2)); if (en) { const p = t - en; this.ping += (p - this.ping) * 0.1; } this.oyo = t; let f; try { f = abre(b, 4); } catch { return; } const u = this.buf[this.buf.length - 1]; if (u && f.tick <= u.tick) return; this.buf.push(f); if (this.buf.length > 40) this.buf.shift();
    const d = f.t - t / 1000; if (this.des == null) this.des = d; const dif = d - this.des; this.vibra += (Math.abs(dif) - this.vibra) * 0.06; this.des += dif * (dif > 0 ? 0.12 : 0.03);
  }
  avanza(dt, entrada) { const t = ahora(); if (!this.gente || this.motivo || this.yo < 0) { if (this.anf && t - this.ultEnv > 1000) { this.ultEnv = t; this.rtc?.mandar(empacaEntrada(entradaVacia(), this.nada || 0)); } return; } const pies = TECLAS.reduce((n, k, i) => n | (entrada[k] ? 1 << i : 0), 0) + (Math.round(entrada.mx * 2) + 2) * 100 + (Math.round(entrada.mz * 2) + 2) * 1000 + entrada.salto * 1e4; if (t - this.ultEnv < (this.directo ? 15 : pies !== this.ultPies ? 35 : 90)) return; this.ultPies = pies; this.ultEnv = t; // frenar, doblar, agarrar o saltar no pueden esperar
    this.sec = (this.sec + 1) & 65535 || 1; this.mando.set(this.sec, t); this.mando.delete((this.sec - 200 + 65536) & 65535); const b = empacaEntrada(entrada, this.sec); if (this.directo) this.rtc.mandar(b); else this.canal.mandar({ t: 'bin', b: aBase64(b), p: this.anf }, true); }
  // se dibuja un pelito en el pasado: lo justo para tener siempre dos fotos entre las que moverse
  foto() {
    const B = this.buf; if (!B.length) return null; const atraso = this.directo ? Math.min(0.2, 0.045 + this.vibra * 2.2) : Math.min(0.5, 0.2 + this.vibra * 2), t = ahora() / 1000 + this.des - atraso;
    while (this.evs.length && this.evs[0][0] <= t) for (const e of this.evs.shift()[1]) this.sucesos.push(abreEv(e)); let i = B.length - 1; while (i > 0 && B[i].t > t) i--; if (i > 1) { B.splice(0, i - 1); i = 1; } const a = B[i], b = B[i + 1]; if (!b || t <= a.t) return a; return mezcla(a, b, (t - a.t) / (b.t - a.t));
  }
  ponEquipo(_, eq) { this.pide({ t: 'eq', eq }); }
  pide(m) { if (!this.rtc?.decir(m)) this.canal.mandar({ ...m, p: this.anf }); }
  salir() { this.pide({ t: 'chau' }); this.fin = true; Latido.no(this.lat); setTimeout(() => { this.rtc?.cerrar(); this.canal.cerrar(); }, 500); }
}

import R from '../vendor/rapier/rapier.js';
import { carga } from './dibujo/carga.js';
import { Escena } from './dibujo/escena.js';
import { Anfitrion, Invitado, cfgSana } from './partida.js';
import { Control } from './control.js';
import { Tactil } from './tactil.js';
import { MenuPad } from './menu-pad.js';
import { Sonido } from './sonido.js';
import { Menu, Hud, limpio } from './ui.js';
import { Entrena } from './entrena.js';
import { MAPAS } from './sim/mapas.js';
import { MODOS } from './sim/modos.js';
import { ultimoJuego, tabla } from './torneo.js';
import { limpiaCodigo, nuevoCodigo } from './red/codigos.js';
import { Latido } from './red/latido.js';
import { FL, PF } from './foto.js';

const $ = (s) => document.querySelector(s), guarda = (c, v) => { try { localStorage.setItem('coliseo-' + c, JSON.stringify(v)); } catch {} }, trae = (c, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem('coliseo-' + c)) }; } catch { return d; } };
const aj = trae('ajustes', { efectos: 0.8, tribuna: 0.6, musica: 0.5, sens: 1, invertir: false, chuleta: true, completa: true, calidad: matchMedia('(pointer: coarse)').matches ? 0 : 2 }), yo = trae('yo', { nom: '' }), cfg = cfgSana(trae('partida', { mapa: 'torneo', total: 4, nivel: 1, corto: 1 }));
let P = null, E, ctl, son, menu, hud, ent = null, pausa = false, fin = false, enJuego = false, orbita = 0, ult = performance.now(), lentos = 0, cuadros = 0, mirando = 0;

function avisa(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('si'); clearTimeout(avisa.t); avisa.t = setTimeout(() => a.classList.remove('si'), 2600); }
const nom = () => yo.nom.trim() || 'Gladiador';

// ---- de fondo, en el menú, los bots se pelean solos
function fondo() { enJuego = false; pausa = fin = false; ent = null; hud.ve(false); $('#pasos').hidden = true; ctl.activo = false; ctl.destraba(); P = new Anfitrion({ R, nom: 'x', cfg: { mapa: 'azar', total: 5, nivel: 2 } }); P.esFondo = true; P.personas = []; P.alEmpezar = () => { E.arma(P.mapa, P.gente); }; P.empieza(); }
function cierraP() { P?.salir(); P = null; }
function arranca() { // empezó una partida (mía o de la sala)
  enJuego = true; pausa = fin = false; mirando = 0; E.arma(P.mapa, P.gente); hud.arma(P.gente, MAPAS[P.mapa], P.yo, P.meta, P.tiempo, P.torneo); hud.ve(true); hud.chuleta(aj.chuleta); pisaba.length = 0; ctl.fija = false; rival = -1; menu.cierra(); ctl.suelta(); ctl.activo = true; const f = P.foto(), g = f?.g[P.yo]; if (g) ctl.yaw = Math.atan2(-g.x, -g.z); ctl.pitch = -0.14; ctl.traba(); ent = P.entrena ? new Entrena($('#pasos')) : null; $('#pasos').hidden = !ent;
  if (g == null && P.yo >= 0) porMirar = true;
}
// con Tab la cámara se queda mirando a un rival: el que tengas más de frente
let rival = -1; const pisaba = [];
function fijando(f, dt) {
  const g = f.g[P.yo]; if (!ctl.fija || !g || g.fl & 1) { rival = -1; return; } const vale = (i) => i !== P.yo && f.g[i] && !(f.g[i].fl & 1) && !(P.gente[i].eq >= 0 && P.gente[i].eq === P.gente[P.yo].eq), hacia = (o) => Math.atan2(o.x - g.x, o.z - g.z), dif = (a) => Math.abs(Math.atan2(Math.sin(a - ctl.yaw), Math.cos(a - ctl.yaw)));
  if (rival < 0 || !vale(rival)) { let m = 1e9; rival = -1; f.g.forEach((o, i) => { if (!vale(i)) return; const d = Math.hypot(o.x - g.x, (o.y - g.y) * 1.5, o.z - g.z) * (1 + dif(hacia(o)) * 0.6); if (d < m) { m = d; rival = i; } }); }
  if (rival >= 0 && Math.hypot(f.g[rival].x - g.x, f.g[rival].z - g.z) > 0.5) ctl.sigueA(hacia(f.g[rival]), dt);
}
// cada pie que se apoya se escucha y levanta arena
function pisadas(f) { f.g.forEach((g, i) => { const a = pisaba[i] || 0, b = g.fl & (FL.eliminado | FL.trepa | FL.cargado | FL.flojo | FL.ko) ? 0 : g.pf & 3; pisaba[i] = b; if (!(a & ~b) || g.fl & (FL.trepa | FL.cargado | FL.flojo)) return; const p = { x: g.x, y: g.y - 0.95, z: g.z }; son.pisada(p, i === P.yo, Math.hypot(g.bl, g.bf) > 0.25); E.ef.polvo(p, g.fl & FL.corre ? 6 : 2, g.fl & FL.corre ? 0.9 : 0.45); }); }
let porMirar = false; // el invitado todavía no recibió la primera foto
function nuevaSolo(entrena) { cierraP(); P = new Anfitrion({ R, nom: nom(), cfg: entrena ? { mapa: 'torre', total: 2, nivel: 0 } : cfg }); P.alEmpezar = arranca; P.empieza(entrena); }
const seguir = () => { if (P?.soyAnfitrion && P.torneo?.gano && menu.cual === 'tabla') P.sigue(); };
function crear() { cierraP(); P = new Anfitrion({ R, nom: nom(), cfg, codigo: nuevoCodigo() }); engancha(); fondoQuieto(); menu.sala(P); }
function entrar(c) { const cod = limpiaCodigo(c); if (cod.length !== 5) { menu.unirse(c, 'El código tiene 5 letras o números.'); return; } cierraP(); P = new Invitado({ nom: nom(), codigo: cod }); engancha(); fondoQuieto(); menu.esperando(cod, 'Buscando la sala…'); }
function fondoQuieto() { enJuego = false; hud.ve(false); ctl.activo = false; }
function engancha() { P.alEmpezar = arranca; P.alAvisar = avisa; P.alCambiar = refresca; }
function refresca() {
  if (!P || P.esFondo) return; if (P.motivo) { enJuego = false; ctl.activo = false; ctl.destraba(); hud.ve(false); menu.problema({ llena: 'La sala está llena: entran hasta 6.', cerro: 'Quien creó la sala la cerró.', version: 'Uno de los dos tiene una versión vieja del juego. Recarguen la página los dos.' }[P.motivo] || 'Se cortó la conexión con la sala.'); return; }
  if (P.enSala) { if (enJuego) { enJuego = false; ctl.activo = false; ctl.destraba(); hud.ve(false); fin = false; } if (P.codigo) { if (P.soyAnfitrion || P.anf) { if (['', 'sala', 'esperando', 'fin', 'tabla', 'pausa', 'inicio'].includes(menu.cual)) menu.sala(P); } else menu.esperando(P.codigo, P.perdido ? 'No encuentro esa sala. Fijate que el código esté bien y que quien la creó siga con el juego abierto.' : 'Buscando la sala…'); } } else if (enJuego && hud.gente) P.gente.forEach((g, i) => { const d = hud.nombres[i]; if (d && d.firstChild.data !== g.nom) d.firstChild.data = g.nom; hud.gente[i] = g; });
}
function pausar(si) { if (!enJuego || fin) return; pausa = si; if (si) { ctl.activo = false; ctl.destraba(); menu.pausa(!!P.codigo, P.soyAnfitrion, P.entrena); } else { menu.cierra(); ctl.activo = true; ctl.traba(); } }

const hace = (a, v, el) => {
  son.arranca();
  if (a === 'escribe') { const i = el.dataset.i; if (i === 'nom') { yo.nom = v; guarda('yo', yo); } else if (i === 'cod') el.value = v.toUpperCase().replace(/[^A-Z0-9]/g, ''); else if (i.startsWith('aj-')) { aj[i.slice(3)] = +v; son.ponVol(); guarda('ajustes', aj); } return; }
  const cambia = (o) => { Object.assign(cfg, cfgSana({ ...cfg, ...o })); guarda('partida', cfg); if (P?.codigo && P.soyAnfitrion) P.ponCfg(cfg); else menu.solo(cfg); };
  ({
    solo: () => menu.solo(cfg), crear, unirse: () => menu.unirse(), entrar: () => entrar(menu.el.querySelector('input.cod')?.value || ''), entrena: () => nuevaSolo(true), ayuda: () => menu.ayuda(), ajustes: () => menu.ajustes(aj), 'ayuda-p': () => menu.ayuda(true), 'ajustes-p': () => menu.ajustes(aj, true), volver: () => menu.inicio(yo.nom), pausa: () => pausar(true), seguir: () => pausar(false),
    dale: () => { if (P?.codigo || (P && !P.esFondo && fin)) P.empieza(); else nuevaSolo(); }, sigue: seguir, mapa: () => cambia({ mapa: v }), total: () => cambia({ total: +v }), nivel: () => cambia({ nivel: +v }), equipos: () => cambia({ equipos: +v }), corto: () => cambia({ corto: +v }), equipo: () => P.ponEquipo(P.id, +v),
    alasala: () => { if (P.codigo) { P.alaSala(); enJuego = pausa = fin = false; hud.ve(false); ctl.activo = false; menu.sala(P); } else { cierraP(); fondo(); menu.solo(cfg); } }, salir: () => { ctl.achica(); cierraP(); fondo(); menu.inicio(yo.nom); if (location.hash) history.replaceState(null, '', location.pathname + location.search); },
    copiar: async () => { const u = `${location.origin}${location.pathname}#${P.codigo}`; try { await navigator.clipboard.writeText(`Vení a jugar a Escalada del Caos: ${u}`); avisa('Invitación copiada'); } catch { avisa('Pasales el código ' + P.codigo); } },
    'aj-invertir': () => { aj.invertir = !!+v; guarda('ajustes', aj); menu.ajustes(aj, pausa); }, 'aj-completa': () => { aj.completa = !!+v; guarda('ajustes', aj); if (!aj.completa) ctl.achica(); menu.ajustes(aj, pausa); }, 'aj-calidad': () => { aj.calidad = +v; guarda('ajustes', aj); menu.ajustes(aj, pausa); ponCalidad(); },
  })[a]?.();
};
function ponCalidad() { E.cambiaCalidad(aj.calidad); if (P?.gente && E.s) E.arma(P.mapa, P.gente); }

const DATO = { corona: (n) => `${n} s con la corona`, muralla: (n) => `${n} ${n === 1 ? 'campanazo' : 'campanazos'}`, botin: (n) => `${n} ${n === 1 ? 'cofre' : 'cofres'}` };
function termina(f) {
  fin = true; P.sigueA = performance.now() + 11000; const modo = MAPAS[P.mapa].modo, R0 = MODOS[modo].rondas, gente = P.gente, eq = gente[0].eq >= 0, g = f.gana, mio = (i) => i === P.yo || (eq && gente[i]?.eq === gente[P.yo]?.eq), nomEq = (q) => (q ? 'Azul' : 'Rojo');
  const filas = f.g.map((x, i) => ({ ...gente[i], p: Math.floor(R0 ? x.rondas : x.puntos), i })).sort((a, b) => (b.i === g) - (a.i === g) || b.p - a.p).map((x) => ({ nom: x.nom, color: x.color, dato: R0 ? `${x.p} ${x.p === 1 ? 'ronda' : 'rondas'}` : DATO[modo](x.p) })), titulo = (i) => (mio(i) ? '¡Ganaste!' : eq ? `Gana el ${nomEq(gente[i]?.eq)}` : `Ganó ${limpio(gente[i]?.nom || 'nadie')}`);
  const id = P.n; setTimeout(() => {
    if (!P || P.n !== id || !fin || P.enSala) return; const T = P.torneo; ctl.activo = false; ctl.destraba();
    if (T) { const t = tabla(T, gente).map((x) => ({ nom: x.eq >= 0 ? 'Equipo ' + nomEq(x.eq) : gente[x.i].nom, color: gente[x.i]?.color ?? 0x888888, p: x.p, mas: x.mas, i: x.i, yo: x.i >= 0 && mio(x.i) })); if (!ultimoJuego(T)) { menu.tabla(t, titulo(g), MAPAS[P.mapa], MAPAS[T.lista[T.i + 1]], T, P.soyAnfitrion); return; } menu.fin(t.map((x) => ({ ...x, dato: `${x.p} puntos` })), t[0].yo ? '¡Campeón de Roma!' : `Campeón: ${limpio(t[0].nom)}`, P.soyAnfitrion, !!P.codigo, 'Otro torneo'); return; }
    menu.fin(filas, titulo(g), P.soyAnfitrion, !!P.codigo);
  }, 3000);
}

// ---- reloj. La simulación también corre con la pestaña tapada si hay gente conectada
function simula(ahora) { const dt = Math.min(0.25, (ahora - ult) / 1000); ult = ahora; if (!P) return dt; if (pausa && !P.codigo) return dt; P.avanza(dt, ctl.lee(Math.min(dt, 0.05))); return dt; }
Latido.cada(100, () => { if (document.hidden && P?.codigo) simula(performance.now()); });
function cuadro(t) {
  requestAnimationFrame(cuadro); if (document.hidden) return;
  ctl.joystick(Math.max(0, Math.min(0.05, (t - ult) / 1000)));
  ctl.tactil.muestra(ent && !ent.listo);
  const dt = simula(t), f = P?.foto();
  if (!f) { if (P) P.sucesos.length = 0; if (E.s && E.fUlt) E.dibuja(E.fUlt, dt, 0, orbitando(dt)); return; } if (f.g.length !== E.m?.length) return;
  E.fUlt = f; E.yo = P.esFondo ? -1 : P.yo; for (const e of P.sucesos.splice(0)) { E.ef.suceso(e, E); if (!P.esFondo) { son.suceso(e, P.yo); hud.suceso(e, f); ent?.suceso(e, P.yo); } }
  if (enJuego) {
    fijando(f, dt); pisadas(f); hud.fijo(rival); const g = f.g[P.yo]; ctl.conArma = !!g && g.arma >= 0; ctl.colgado = !!g && !!(g.fl & FL.trepa); ctl.enAire = !!g && !!(g.pf & 16); if (porMirar && g) { porMirar = false; ctl.yaw = Math.atan2(-g.x, -g.z); } let sigo = P.yo; if (!g || g.fl & FL.eliminado) { const vivos = f.g.map((x, i) => i).filter((i) => !(f.g[i].fl & 1)); if (!vivos.includes(mirando)) mirando = vivos[0] ?? 0; sigo = mirando; if (f.fase === 'fin' && f.gana >= 0) sigo = f.gana; }
    E.dibuja(f, dt, sigo, { yaw: ctl.yaw, pitch: -ctl.pitch }); hud.pone(f, E.cam, dt, E, P.codigo && !P.soyAnfitrion ? (P.perdido ? 'Esperando a quien creó la sala…' : P.directo ? `${Math.round(P.ping)} ms` : 'Conexión indirecta: va con más retraso') : '', pausa, ctl.faltaClic && !fin); ent?.pone(f, P, dt);
    if (f.fase === 'fin' && !fin) termina(f); if (fin && f.fase !== 'fin') fin = false; const o = son.oreja; o.x = E.cam.position.x; o.y = E.cam.position.y; o.z = E.cam.position.z; o.yaw = ctl.yaw; const m = Math.max(...f.g.map((x) => (MODOS[MAPAS[P.mapa].modo].rondas ? x.rondas : x.puntos) / Math.max(3, P.meta || 3)), f.jugado > 45 ? 0.6 : 0);
    if (menu.cual === 'tabla') menu.cuenta((P.sigueA - performance.now()) / 1000);
    son.paso(E.mundo.animo, m, f.fase === 'juego' && !pausa); mide(dt);
  } else { E.dibuja(f, dt, 0, orbitando(dt)); son.paso(E.mundo.animo * 0.4, 0, false); if (P.esFondo && f.fase === 'fin' && f.t - (P.finT ||= f.t) > 4) { P.finT = 0; P.empieza(); } }
}
const VISTA = { corona: [12.2, 5.6, 4, 2.6], foso: [11, 5.2, 3.4, -0.4], lianas: [10.5, 5, 3.4, -0.4], subida: [11.5, 9.5, 4, 8.6], muralla: [11, 6.5, 4, 5], botin: [12, 6, 4, 1.4], papa: [11, 5.6, 4, 1] }; // [lejos, alto, corrimiento, alto al que mira]
function orbitando(dt) { orbita += dt * 0.09; const [r, y, d, q] = VISTA[E.mapa?.modo] || VISTA.corona, a = E.mapa?.modo === 'muralla' ? Math.sin(orbita) * 0.7 : orbita, x = Math.sin(a) * r, z = Math.cos(a) * r; return { fija: true, p: { x, y, z }, q: { x: -Math.cos(a) * d, y: q, z: Math.sin(a) * d } }; }
// si la compu no da abasto, baja sola la calidad una vez
function mide(dt) { cuadros++; if (dt > 0.034) lentos++; if (cuadros > 300) { if (lentos > 170 && aj.calidad > 0 && !mide.ya) { mide.ya = true; aj.calidad--; guarda('ajustes', aj); ponCalidad(); avisa('Bajé los gráficos para que vaya más fluido'); } cuadros = lentos = 0; } }

try {
  const barra = $('#carga i'); if (!document.createElement('canvas').getContext('webgl2')) throw new Error('sin webgl'); await Promise.all([R.init(), carga((x) => { barra.style.width = Math.round(x * 100) + '%'; })]);
  E = new Escena($('#escena'), aj.calidad); son = new Sonido(aj); ctl = new Control(E.r.domElement, aj); menu = new Menu(hace); hud = new Hud(); menu.alClic = () => son.toca('boton', { v: 0.5, eco: 0 });
  ctl.tactil = new Tactil(ctl, $('#tactil'));
  const navegacion = new MenuPad(menu);
  ctl.alMenu = (...args) => navegacion.lee(...args);
  ctl.alCambiar = () => {
    navegacion.actualiza();
    hud.cache.modo = null;
    ent?.muestra();
    ctl.tactil.muestra(ent && !ent.listo);
  };
  ctl.alTocar = c => { if (c === 'KeyN') ent?.saltea(); };
  ctl.alCtrl = () => avisa('Agachate con Z: Ctrl + W te cierra la pestaña');
  // si igual se escapa una combinación que cierra la pestaña, el navegador pregunta antes
  addEventListener('beforeunload', (e) => { if (enJuego && !fin) { e.preventDefault(); e.returnValue = ''; } });
  ctl.alSoltar = () => pausar(true); ctl.alPausar = () => pausar(!pausa); E.r.domElement.addEventListener('click', () => { son.arranca(); if (enJuego && !pausa && !fin) ctl.traba(); }); addEventListener('keydown', (e) => { if (e.code === 'Escape' && enJuego && !fin) { if (!pausa) pausar(true); } if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && menu.cual === 'tabla') { e.preventDefault(); seguir(); } if (e.code === 'KeyH' && enJuego && !e.repeat) { aj.chuleta = !aj.chuleta; guarda('ajustes', aj); hud.chuleta(aj.chuleta); } });
  addEventListener('hashchange', () => { if (/^#[A-Z0-9]{5}$/i.test(location.hash)) entrar(location.hash.slice(1)); }); addEventListener('pagehide', () => { if (P?.codigo) P.salir(); }); addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  fondo(); menu.inicio(yo.nom); if (/^#[A-Z0-9]{5}$/i.test(location.hash)) entrar(location.hash.slice(1)); requestAnimationFrame(cuadro); $('#carga').classList.add('va'); setTimeout(() => $('#carga').remove(), 700); window.CO = { get P() { return P; }, get E() { return E; }, ctl, hace, menu, hud, son };
} catch (e) { console.error(e); $('#carga p').textContent = String(e.message) === 'sin webgl' ? 'Este navegador no puede mostrar gráficos 3D. Probá con Chrome, Edge o Firefox actualizados, y con la aceleración por hardware activada.' : 'No se pudo cargar el juego. Revisá la conexión y recargá la página.'; }

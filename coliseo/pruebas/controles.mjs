// node pruebas/controles.mjs — sin navegador, sin joystick físico ni conexión.
import assert from 'node:assert/strict';
import { Control } from '../js/control.js';
import { Tactil } from '../js/tactil.js';

const ventana = new EventTarget();
globalThis.addEventListener = ventana.addEventListener.bind(ventana);
globalThis.document = Object.assign(new EventTarget(), { body: { dataset: {} } });
globalThis.matchMedia = () => ({ matches: true });
globalThis.innerWidth = 800; globalThis.innerHeight = 360;
const mando = {
  index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
};
let mandos = [mando];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => mandos }, configurable: true });
const ctl = new Control(new EventTarget(), { sens: 1 });
const leer = () => ({ ...ctl.lee(1 / 60) });
function cuadro(...botones) {
  mando.buttons.forEach((b, i) => { b.pressed = botones.includes(i); });
  ctl.joystick(1 / 60);
  return leer();
}

assert.equal(ctl.modo, 'tacto');
ctl.alMenu = (_, ap) => { if (ap(0)) ctl.activo = true; };
cuadro(0);
assert.equal(ctl.modo, 'pad');
assert(ctl.activo);
assert.equal(cuadro(0).salto, 0, 'A abre el juego sin saltar');
cuadro();
const antes = cuadro(0, 1, 2, 3, 11);
for (const k of ['salto', 'patada', 'planchazo', 'usar']) assert.equal(antes[k], 1);
assert(ctl.fija);
assert.deepEqual(cuadro(0, 1, 2, 3, 11), antes, 'mantener sin repetir');
cuadro(6);
assert.equal(cuadro().nL, 1, 'toque de gatillo');
ctl.enAire = true;
cuadro(6, 7);
assert(leer().L && leer().R, 'dos manos al saltar');
ctl.colgado = true;
assert.equal(cuadro(7).nL, 1, 'trepar sin pegar');
cuadro();
ctl.enAire = ctl.colgado = false;
mando.axes = [0.1, -0.1, 0, 0];
assert.equal(Math.hypot(cuadro().mx, leer().mz), 0, 'zona muerta');
mando.axes = [1, -1, 0.9, 0.6];
const mueve = cuadro(10);
assert(mueve.corre && mueve.yaw < 0 && mueve.pitch < 0);
assert(Math.abs(Math.hypot(mueve.mx, mueve.mz) - 1) < 1e-6);
assert(cuadro().corre && cuadro(5).agachado && !leer().corre);
cuadro(7);
mandos = [];
const sin = cuadro();
assert(!sin.R && !sin.corre && !sin.agachado && !sin.mz && !sin.mx);
assert.equal(sin.nR, 0, 'desconectar no dispara');
assert.equal(ctl.modo, 'tacto');
mandos = [mando];
mando.axes.fill(0);
cuadro(7);
ventana.dispatchEvent(new Event('blur'));
assert.equal(ctl.mano[1], null);
ventana.dispatchEvent(new Event('focus'));
assert.equal(cuadro(0, 7).salto, 1, 'al volver hay que soltar el mando');
cuadro();
assert.equal(cuadro(0).salto, 2);
cuadro();
console.log('BIEN joystick, menú, botones, cámara, carrera, desconexión y foco');

// Solo se simula la geometría y la captura. Los eventos llegan al código de juego.
const nodo = t => Object.assign(new EventTarget(), {
  dataset: { t }, style: {}, classList: { remove() {}, add() {}, toggle() {} },
  setAttribute() {}, querySelector: () => ({ style: {} }),
  closest() { return t ? this : null; },
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 100, height: 100 }),
});
const el = nodo();
el.setPointerCapture = () => {};
el.querySelectorAll = () => ['ambas', 'mover', 'izq', 'der', 'salto', 'fijar', 'saltarPaso'].map(nodo);
const tacto = ctl.tactil = new Tactil(ctl, el);
ctl.cambia('tacto');
const inicio = (id, boton, x = 50, y = 50) => tacto.inicia({
  pointerId: id, target: tacto.bot[boton] || el, clientX: x, clientY: y, timeStamp: 100, preventDefault() {},
});
const fin = (id, t = 130, cancelar = false) => tacto.termina({ pointerId: id, timeStamp: t }, cancelar);
inicio(1, 'mover', 50, 5);
inicio(2, 'mirar');
inicio(3, 'der');
const yaw = ctl.yaw;
tacto.mueve({ pointerId: 2, clientX: 85, clientY: 15 });
assert(leer().corre && ctl.yaw < yaw);
fin(3);
assert.equal(leer().nR, 1);
inicio(3, 'der'); fin(3, 800);
inicio(3, 'der'); fin(3, 118, true);
assert.equal(leer().nR, 1, 'mantener o cancelar no pega');
inicio(3, 'ambas'); fin(3);
inicio(4, 'salto'); fin(4);
assert(leer().L && leer().R && leer().corre && leer().salto === 3);
inicio(3, 'izq');
assert(!leer().L && leer().R);
fin(3);
assert(leer().L && leer().R);
inicio(3, 'ambas'); fin(3);
assert(!leer().L && !leer().R && leer().nR === 1);
inicio(3, 'ambas'); fin(3);
ventana.dispatchEvent(new Event('resize'));
assert(!leer().L && !leer().R && !leer().corre && !leer().mx);
inicio(1, 'mover', 50, 5);
inicio(2, 'izq');
ctl.activo = false; fin(2);
ctl.activo = true;
assert(!leer().corre && !leer().L && leer().nL === 1);
console.log('BIEN multitáctil, agarre doble y alternado, giro de pantalla y pausa');

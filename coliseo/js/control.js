// Teclado, mouse y joystick -> lo que aprieta el jugador. Un toque de clic pega; mantenerlo agarra.
import { entradaVacia } from './sim/gladiador.js';
const TOQUE = 0.19, tope = (x, a, b) => Math.max(a, Math.min(b, x));

export class Control {
  constructor(lienzo, ajustes) {
    Object.assign(this, { lienzo, aj: ajustes }); this.e = entradaVacia(); this.yaw = 0; this.pitch = -0.14; this.t = {}; this.mano = [null, null]; this.activo = false; this.conArma = false; this.pad = {}; this.usaPad = false;
    addEventListener('keydown', (ev) => { if (!this.activo || ev.target.matches?.('input')) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) ev.preventDefault(); if (ev.repeat) return; this.t[ev.code] = 1; this.usaPad = false; this.tecla(ev.code); });
    addEventListener('keyup', (ev) => { this.t[ev.code] = 0; if (ev.code === 'KeyJ') this.sueltaMano(0); if (ev.code === 'KeyL') this.sueltaMano(1); });
    addEventListener('blur', () => this.suelta());
    lienzo.addEventListener('contextmenu', (ev) => ev.preventDefault());
    addEventListener('mousedown', (ev) => { if (!this.activo || !this.trabado) return; ev.preventDefault(); this.usaPad = false; if (ev.button === 0) this.aprietaMano(0); else if (ev.button === 2) this.aprietaMano(1); else if (ev.button === 1) this.mas('patada'); });
    addEventListener('mouseup', (ev) => { if (ev.button === 0) this.sueltaMano(0); else if (ev.button === 2) this.sueltaMano(1); });
    addEventListener('mousemove', (ev) => { if (!this.activo || !this.trabado) return; const s = 0.0023 * this.aj.sens, lim = 180; this.gira(-tope(ev.movementX, -lim, lim) * s, -tope(ev.movementY, -lim, lim) * s * (this.aj.invertir ? -1 : 1)); });
    document.addEventListener('pointerlockchange', () => { const antes = this.trabado; this.trabado = document.pointerLockElement === lienzo; if (antes && !this.trabado) { this.suelta(); this.alSoltar?.(); } });
  }
  // hay que hacer clic para que el navegador preste el mouse
  get faltaClic() { return this.activo && !this.trabado && !this.usaPad && !this.sinMouse; }
  traba() { if (this.trabado) return; try { const p = this.lienzo.requestPointerLock(); p?.catch?.(() => {}); } catch {} }
  destraba() { if (document.pointerLockElement) document.exitPointerLock(); }
  gira(dy, dp) { this.yaw += dy; this.pitch = tope(this.pitch + dp, -1.05, 0.75); }
  mas(k) { this.e[k] = (this.e[k] + 1) & 255; }
  tecla(c) {
    if (c === 'KeyJ' || c === 'KeyL' || c.startsWith('Arrow')) this.sinMouse = true;
    if (c === 'Space') this.mas('salto'); else if (c === 'ShiftLeft' || c === 'ShiftRight') this.mas('planchazo'); else if (c === 'KeyF' || c === 'KeyQ') this.mas('patada'); else if (c === 'KeyE') this.mas('usar');
    else if (c === 'KeyJ') this.aprietaMano(0); else if (c === 'KeyL') this.aprietaMano(1); this.alTocar?.(c);
  }
  aprietaMano(l) { if (this.mano[l] != null) return; this.mano[l] = performance.now(); if (l === 1 && this.conArma) { this.mas('nR'); this.pego = true; } else if (l === 1) this.pego = false; }
  sueltaMano(l) { const t = this.mano[l]; if (t == null) return; this.mano[l] = null; if (!this.activo || (performance.now() - t) / 1000 > TOQUE) return; if (l === 1 && this.pego) return; this.mas(l ? 'nR' : 'nL'); }
  suelta() { this.t = {}; this.mano = [null, null]; }
  joystick(dt) {
    const p = [...(navigator.getGamepads?.() || [])].find((x) => x && x.connected && x.mapping === 'standard'); if (!p) return null; const z = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82), b = p.buttons.map((x) => x.pressed || x.value > 0.4), A = this.pad, ap = (i) => b[i] && !A[i];
    if (b.some(Boolean) || p.axes.some((x) => Math.abs(x) > 0.3)) this.usaPad = true;
    if (this.activo) { this.gira(-z(p.axes[2] || 0) * 3 * dt * this.aj.sens, -z(p.axes[3] || 0) * 2 * dt * this.aj.sens * (this.aj.invertir ? -1 : 1)); if (ap(0)) this.mas('salto'); if (ap(1)) this.mas('planchazo'); if (ap(2)) this.mas('patada'); if (ap(3)) this.mas('usar'); for (const [l, i, k] of [[0, 6, 4], [1, 7, 5]]) { const ya = b[i] || b[k], era = A[i] || A[k]; if (ya && !era) this.aprietaMano(l); else if (!ya && era) this.sueltaMano(l); } if (ap(9)) this.alPausar?.(); }
    this.pad = b; return { x: z(p.axes[0]), y: z(p.axes[1]), c: b[10] };
  }
  lee(dt) {
    const e = this.e, t = this.t, p = this.joystick(dt); if (t.ArrowLeft) this.gira(2.4 * dt, 0); if (t.ArrowRight) this.gira(-2.4 * dt, 0); if (t.ArrowUp) this.gira(0, 1.4 * dt); if (t.ArrowDown) this.gira(0, -1.4 * dt);
    let ad = (t.KeyW ? 1 : 0) - (t.KeyS ? 1 : 0), de = (t.KeyD ? 1 : 0) - (t.KeyA ? 1 : 0); if (p && this.usaPad) { ad -= p.y; de += p.x; } const l = Math.hypot(ad, de); if (l > 1) { ad /= l; de /= l; } if (!this.activo) ad = de = 0;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); e.mx = s * ad - c * de; e.mz = c * ad + s * de; e.yaw = this.yaw; e.pitch = this.pitch + 0.14;
    // recién agarra cuando ya no puede ser un golpe
    const a = performance.now(), man = (k) => this.activo && this.mano[k] != null && a - this.mano[k] > TOQUE * 1000 * 0.75; e.L = man(0); e.R = man(1); e.agachado = this.activo && !!(t.KeyC || (p && p.c)); return e;
  }
}

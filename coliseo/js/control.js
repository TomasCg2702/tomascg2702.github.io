// Teclado, mouse, pantalla y joystick -> lo que aprieta el jugador. WASD camina, el mouse mira y mueve los brazos.
// Un toque de clic es una piña; mantenerlo estira ese brazo y agarra lo que toque.
import { entradaVacia } from './sim/gladiador.js';
const TOQUE = 0.17, tope = (x, a, b) => Math.max(a, Math.min(b, x));
const TECLAS = [...'QWERTASDFGCVXZNTJLHI'].map((c) => 'Key' + c).concat('Tab', 'Space', 'ControlLeft', 'ShiftLeft', 'AltLeft'); // Escape no: tiene que servir para salir
const MANOS = { KeyJ: 0, KeyL: 1 };

export class Control {
  constructor(lienzo, ajustes) {
    Object.assign(this, { lienzo, aj: ajustes, yaw: 0, pitch: -0.14, t: {}, mano: [null, null], activo: false, conArma: false, colgado: false, enAire: false, pad: [], fija: false });
    this.e = entradaVacia();
    this.tieneTacto = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this.cambia(this.tieneTacto ? 'tacto' : 'teclas');
    // Cambiar de dispositivo nunca debe interpretar una mano apretada como una piña.
    addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'touch' || ev.pointerType === 'pen') {
        this.tieneTacto = true;
        this.cambia('tacto');
      } else if (ev.pointerType === 'mouse') this.cambia('teclas');
    }, true);
    addEventListener('keydown', (ev) => {
      if (!this.activo || ev.target.matches?.('input')) return;
      // Ctrl+S, Ctrl+D y compañía no tienen que abrir ventanas en medio de una pelea. Ctrl+W solo se puede frenar en pantalla completa
      if (['Space', 'Tab', 'AltLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code) || ((ev.ctrlKey || ev.metaKey) && /^(Key[A-Z]|Digit\d)$/.test(ev.code) && !(ev.shiftKey && ev.code === 'KeyI'))) ev.preventDefault();
      if (ev.code === 'ControlLeft' && !ev.repeat && !this.completa) this.alCtrl?.();
      if (ev.repeat) return;
      this.cambia('teclas'); this.t[ev.code] = 1; this.tecla(ev.code);
    });
    addEventListener('keyup', (ev) => { this.t[ev.code] = 0; if (this.modo === 'teclas' && ev.code in MANOS) this.sueltaMano(MANOS[ev.code], ev.timeStamp); });
    const interrumpe = () => { this.suelta(); this.esperaNeutro = true; };
    addEventListener('blur', () => { this.sinFoco = true; interrumpe(); });
    addEventListener('focus', () => { this.sinFoco = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) interrumpe(); });
    addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index === this.indice) this.desconecta(); });
    lienzo.addEventListener('contextmenu', (ev) => ev.preventDefault());
    addEventListener('mousedown', (ev) => { if (!this.activo || !this.trabado || this.modo !== 'teclas') return; ev.preventDefault(); if (ev.button === 0) this.aprietaMano(0, ev.timeStamp); else if (ev.button === 2) this.aprietaMano(1, ev.timeStamp); else if (ev.button === 1) this.mas('patada'); });
    addEventListener('mouseup', (ev) => { if (this.modo !== 'teclas') return; if (ev.button === 0) this.sueltaMano(0, ev.timeStamp); else if (ev.button === 2) this.sueltaMano(1, ev.timeStamp); });
    addEventListener('mousemove', (ev) => { if (!this.activo || !this.trabado || this.modo !== 'teclas') return; const s = 0.0023 * this.aj.sens, lim = 180; this.gira(-tope(ev.movementX, -lim, lim) * s, -tope(ev.movementY, -lim, lim) * s * (this.aj.invertir ? -1 : 1)); });
    document.addEventListener('pointerlockchange', () => { const antes = this.trabado; this.trabado = document.pointerLockElement === lienzo; if (antes && !this.trabado && this.modo === 'teclas') { this.suelta(); this.alSoltar?.(); } });
  }
  // hay que hacer clic para que el navegador preste el mouse
  get faltaClic() { return this.activo && !this.trabado && this.modo === 'teclas' && !this.sinMouse; }
  traba() { if (this.modo === 'teclas' && !this.trabado) try { const p = this.lienzo.requestPointerLock(); p?.catch?.(() => {}); } catch {} if (this.modo !== 'pad') this.agranda(); }
  // en pantalla completa el navegador le deja al juego las teclas que si no se guarda, como Ctrl+W
  get completa() { return !!document.fullscreenElement; }
  agranda() {
    if (!this.aj.completa || this.completa || !document.fullscreenEnabled) return;
    try { document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => this.modo === 'teclas' && navigator.keyboard?.lock?.(TECLAS)).catch(() => {}); } catch {}
  }
  achica() { navigator.keyboard?.unlock?.(); if (this.completa) document.exitFullscreen().catch(() => {}); }
  destraba() { if (document.pointerLockElement) document.exitPointerLock(); }
  gira(dy, dp) { this.yaw += dy; this.pitch = tope(this.pitch + dp, -1.05, 0.75); }
  // con el rival fijado, la cámara lo sigue sola
  sigueA(yaw, dt) { const d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)); this.yaw += d * (1 - Math.exp(-7 * dt)); }
  mas(k) { this.e[k] = (this.e[k] + 1) & 255; }
  tecla(c) {
    if (c === 'KeyJ' || c === 'KeyL' || c.startsWith('Arrow')) this.sinMouse = true;
    if (c === 'Space') this.mas('salto'); else if (c === 'KeyQ') this.mas('planchazo'); else if (c === 'KeyC') this.mas('patada');
    else if (c === 'KeyF' || c === 'KeyE') this.mas('usar');
    else if (c === 'Tab') { this.fija = !this.fija; this.alFijar?.(this.fija); }
    else if (c in MANOS) this.aprietaMano(MANOS[c]);
    this.alTocar?.(c);
  }
  // con la hora en que se hizo el clic, no en la que se lo atiende: si la compu viene lenta, un toque corto sigue siendo una piña
  aprietaMano(l, hora) { if (this.mano[l] != null) return; this.mano[l] = hora || performance.now(); if (l === 1) { this.pego = this.conArma; if (this.pego) this.mas('nR'); } }
  sueltaMano(l, hora) { const t = this.mano[l]; if (t == null) return; this.mano[l] = null; if (!this.activo || this.colgado || ((hora || performance.now()) - t) / 1000 > TOQUE) return; if (l === 1 && this.pego) return; this.mas(l ? 'nR' : 'nL'); }
  get activo() { return this._activo; }
  set activo(si) {
    if (!si && this._activo) this.suelta();
    this._activo = si;
    if (!si && this.tactil) this.tactil.el.hidden = true;
  }
  suelta() {
    this.t = {}; this.mano = [null, null]; this.analogico = null; this.padCorre = false;
    this.tactil?.reinicia();
  }
  cambia(modo) {
    if (this.modo === modo) return;
    this.suelta();
    this.modo = document.body.dataset.control = modo;
    if (modo !== 'teclas') this.destraba();
    if (modo !== 'pad' && this.indice != null) this.esperaNeutro = true;
    this.alCambiar?.(modo);
  }
  desconecta() {
    this.indice = null; this.pad = []; this.esperaNeutro = false;
    if (this.modo === 'pad') this.cambia(this.tieneTacto ? 'tacto' : 'teclas');
  }
  // Se consulta una vez por cuadro, incluso en los menús y durante la pausa.
  joystick(dt) {
    if (this.sinFoco || document.hidden) return;
    let mandos;
    try { mandos = Array.from(navigator.getGamepads?.() || []); } catch { mandos = []; }
    const disponibles = mandos.filter(p => p?.connected && p.mapping === 'standard');
    const pulsado = b => b.pressed || b.value > 0.4;
    const enUso = p => p.buttons.some(pulsado) || p.axes.some(x => Math.abs(x) > 0.25);
    const anterior = disponibles.find(p => p.index === this.indice);
    if (!anterior && this.indice != null) this.desconecta();
    const p = anterior && enUso(anterior) ? anterior : disponibles.find(enUso) || anterior || disponibles[0];
    if (!p) { this.esperaNeutro = false; return; }
    if (p.index !== this.indice) {
      if (this.modo === 'pad') this.suelta();
      this.indice = p.index; this.pad = [];
    }
    const prev = this.pad, b = this.pad = p.buttons.map(pulsado);
    const ap = i => b[i] && !prev[i];
    if (this.esperaNeutro) {
      if (!enUso(p)) this.esperaNeutro = false;
      return;
    }
    if (enUso(p)) this.cambia('pad');
    if (this.modo !== 'pad') return;
    const eje = i => {
      const v = p.axes[i] || 0;
      return Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82;
    };
    const x = eje(0), y = eje(1);
    if (!this.activo) { this.alMenu?.(b, ap, x, y, eje(3), dt); return; }
    if (ap(9)) { this.alPausar?.(); return; }
    this.gira(-eje(2) * 3 * dt * this.aj.sens, -eje(3) * 2 * dt * this.aj.sens * (this.aj.invertir ? -1 : 1));
    if (ap(0)) this.mas('salto');
    if (ap(1)) this.mas('planchazo');
    if (ap(2)) this.mas('patada');
    if (ap(3)) this.mas('usar');
    if (ap(11)) this.tecla('Tab');
    if (ap(8)) this.tecla('KeyN');
    if (ap(10)) this.padCorre = true;
    if (Math.hypot(x, y) < 0.3) this.padCorre = false;
    for (let l = 0; l < 2; l++) {
      if (ap(l + 6)) this.aprietaMano(l);
      else if (!b[l + 6] && prev[l + 6]) this.sueltaMano(l);
    }
    this.analogico = { x, y, c: b[5] || b[13], x2: b[4], corre: this.padCorre };
  }
  lee(dt) {
    const e = this.e, t = this.t, p = this.modo === 'tacto' ? this.tactil?.ejes : this.analogico, si = this.activo;
    if (t.ArrowLeft) this.gira(2.4 * dt, 0); if (t.ArrowRight) this.gira(-2.4 * dt, 0); if (t.ArrowUp) this.gira(0, 1.4 * dt); if (t.ArrowDown) this.gira(0, -1.4 * dt);
    let ad = (t.KeyW ? 1 : 0) - (t.KeyS ? 1 : 0), de = (t.KeyD ? 1 : 0) - (t.KeyA ? 1 : 0); if (p) { ad -= p.y; de += p.x; } const l = Math.hypot(ad, de); if (l > 1) { ad /= l; de /= l; } if (!si) ad = de = 0;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); e.mx = s * ad - c * de; e.mz = c * ad + s * de; // siempre según para dónde mira la cámara
    e.flojo = si && !!(t.KeyX || p?.x2);
    e.agachado = si && !!(t.KeyZ || (t.ControlLeft && this.completa) || p?.c);
    e.corre = si && !e.agachado && !!(t.ShiftLeft || t.ShiftRight || p?.corre);
    e.yaw = this.yaw; e.pitch = this.pitch + 0.14;
    // recién agarra cuando ya no puede ser un golpe. Colgado no se pega, y saltando con los dos clics tampoco: ahí la mano agarra en el acto
    const a = performance.now(), ya = this.colgado || (this.enAire && this.mano[0] != null && this.mano[1] != null), man = (k) => si && this.mano[k] != null && (ya || a - this.mano[k] > TOQUE * 1000 * 0.8);
    e.L = man(0); e.R = man(1); return e;
  }
}

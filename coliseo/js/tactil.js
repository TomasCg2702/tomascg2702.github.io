// Cada dedo es independiente. Los ejes y las acciones llegan a la misma entrada
// que el teclado y los gatillos, también cuando otra persona aloja la partida.
const puno = 'M5 12V7a2 2 0 0 1 4 0V5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v6l-3 5v2H8v-2l-5-5V9a2 2 0 0 1 2-1m4-1v4m4-5v5m4-3v4M5 12h7q1 3-4 3';
const acciones = [
  ['flojo', 'Flojo', 'M3 7l4 4m0-4-4 4m14-4 4 4m0-4-4 4M7 18q5-5 10 0'],
  ['agacha', 'Agachar', 'M3 4h18M7 8l5 5 5-5M7 14l5 5 5-5'],
  ['usar', 'Usar', 'M3 21l6-6m-4-3 7 7M8 14 17 4l4-1-1 5-10 9'],
  ['plancha', 'Plancha', 'M2 9h8m-6 4h8m-5 4h8m-1-12 8 7-4 3'],
  ['patada', 'Patada', 'M4 4h6l1 7 4 2 4-1 2 2v3l-9 1-8-1v-5l2-2zM4 20h17M15 8l3-4m0 5 4-2'],
  ['salto', 'Saltar', 'M12 16V3M5 10l7-7 7 7M4 19q8 4 16 0'],
  ['izq', 'Izq.', puno], ['ambas', 'Agarrar', 'M9 14l6-5M10 8l3-3a5 5 0 0 1 7 7l-3 3M7 9l-3 3a5 5 0 0 0 7 7l3-3'],
  ['der', 'Der.', puno],
];
const boton = ([id, texto, path]) => `<button type="button" data-t="${id}" aria-label="${texto}" tabindex="-1"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span>${texto}</span></button>`;

export class Tactil {
  constructor(ctl, el) {
    this.ctl = ctl;
    this.el = el;
    this.dedos = new Map();
    el.innerHTML = `<div class="palanca" data-t="mover"><span>Correr</span><i></i></div>
      <div class="acciones">${acciones.map(boton).join('')}</div>
      ${boton(['fijar', 'Fijar', 'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12h.1'])}
      ${boton(['pausa', 'Pausa', 'M7 5h3v14H7zM15 5h3v14h-3z'])}
      <button type="button" data-t="saltarPaso" tabindex="-1">Omitir</button>`;
    this.bot = Object.fromEntries([...el.querySelectorAll('[data-t]')].map(n => [n.dataset.t, n]));
    this.perilla = el.querySelector('.palanca i');
    this.reinicia();
    el.addEventListener('contextmenu', ev => ev.preventDefault());
    el.addEventListener('pointerdown', ev => this.inicia(ev));
    el.addEventListener('pointermove', ev => this.mueve(ev));
    for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      el.addEventListener(tipo, ev => this.termina(ev, tipo !== 'pointerup'));
    }
    addEventListener('resize', () => { if (ctl.modo === 'tacto') ctl.suelta(); });
  }
  muestra(entrenando) {
    const ocultar = this.ctl.modo !== 'tacto' || !this.ctl.activo;
    if (this.el.hidden !== ocultar) this.el.hidden = ocultar;
    if (ocultar) return;
    if (this.bot.saltarPaso.hidden !== !entrenando) this.bot.saltarPaso.hidden = !entrenando;
    this.bot.fijar.classList.toggle('activo', this.ctl.fija);
  }
  reinicia() {
    this.dedos.clear();
    this.ejes = { x: 0, y: 0 };
    this.perilla.style.transform = ''; this.bot.mover.classList.remove('corre');
    for (const b of Object.values(this.bot)) b.classList.remove('activo');
    this.agarra(false);
  }
  // Un toque mantiene ambas manos sin ocupar un pulgar. Al tocar una mano
  // durante el agarre se suelta solo esa, y vuelve a agarrar al levantar el dedo.
  agarra(si) {
    this.ambas = si;
    this.bot.ambas.setAttribute('aria-pressed', String(si));
    this.bot.ambas.querySelector('span').textContent = si ? 'Soltar' : 'Agarrar';
    this.bot.ambas.setAttribute('aria-label', si ? 'Soltar' : 'Agarrar');
    this.bot.ambas.classList.toggle('activo', si);
    if (si) {
      this.ctl.mano = [-Infinity, -Infinity];
      this.ctl.pego = false;
    } else this.ctl.mano = [null, null];
  }
  inicia(ev) {
    if (this.el.hidden || this.ctl.modo !== 'tacto' || !this.ctl.activo) return;
    ev.preventDefault();
    const nodo = ev.target.closest('[data-t]'), a = nodo?.dataset.t || 'mirar';
    if ([...this.dedos.values()].some(d => d.a === a)) return;
    if (a === 'pausa') { this.ctl.alPausar?.(); return; }
    if (a === 'saltarPaso') { this.ctl.tecla('KeyN'); return; }
    const d = { a, nodo, x: ev.clientX, y: ev.clientY };
    this.el.setPointerCapture(ev.pointerId);
    this.dedos.set(ev.pointerId, d);
    if (a !== 'ambas') nodo?.classList.add('activo');
    if (a === 'mover') {
      const r = nodo.getBoundingClientRect();
      d.x = r.x + r.width / 2; d.y = r.y + r.height / 2; d.radio = r.width * 0.4;
      this.mueve(ev);
    } else if (a === 'izq' || a === 'der') {
      d.l = a === 'izq' ? 0 : 1;
      if (this.ambas) this.ctl.mano[d.l] = null;
      else this.ctl.aprietaMano(d.l, ev.timeStamp);
    } else if (a === 'agacha') this.ejes.c = true;
    else if (a === 'flojo') this.ejes.x2 = true;
    else if (a === 'fijar') this.ctl.tecla('Tab');
    else if (a === 'ambas') this.agarra(!this.ambas);
    else if (a !== 'mirar') this.ctl.mas(a === 'plancha' ? 'planchazo' : a);
  }
  mueve(ev) {
    const d = this.dedos.get(ev.pointerId);
    if (!d) return;
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
    if (d.a === 'mover') {
      const r = Math.hypot(dx, dy), f = Math.max(0, Math.min(1, (r / d.radio - 0.1) / 0.9)) / (r || 1);
      this.ejes.x = dx * f; this.ejes.y = dy * f;
      this.ejes.corre = r > d.radio * (this.ejes.corre ? 0.79 : 0.96);
      d.nodo.classList.toggle('corre', this.ejes.corre);
      this.perilla.style.transform = `translate(${dx*f*d.radio}px,${dy*f*d.radio}px)`;
    } else if (d.a === 'mirar' || d.l != null) {
      const s = this.ctl.aj.sens * 3.3 / Math.max(300, Math.min(innerHeight, innerWidth));
      this.ctl.gira(-dx * s, -dy * s * (this.ctl.aj.invertir ? -1 : 1));
      d.x = ev.clientX; d.y = ev.clientY;
    }
  }
  termina(ev, cancelado) {
    const d = this.dedos.get(ev.pointerId);
    if (!d) return;
    this.dedos.delete(ev.pointerId);
    if (d.a !== 'ambas') d.nodo?.classList.remove('activo');
    if (d.a === 'mover') {
      Object.assign(this.ejes, { x: 0, y: 0, corre: false });
      this.perilla.style.transform = ''; d.nodo.classList.remove('corre');
    } else if (d.a === 'agacha') this.ejes.c = false;
    else if (d.a === 'flojo') this.ejes.x2 = false;
    else if (d.l != null) {
      if (this.ambas) this.ctl.mano[d.l] = -Infinity;
      else if (cancelado) this.ctl.mano[d.l] = null;
      else this.ctl.sueltaMano(d.l, ev.timeStamp);
    }
  }
}

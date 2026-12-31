// El mando opera los mismos botones, campos y rangos que el mouse.
export class MenuPad {
  constructor(menu) {
    this.menu = menu;
    this.el = menu.el;
    this.guia = document.createElement('div');
    this.guia.id = 'guia-pad';
    this.guia.hidden = true;
    this.guia.innerHTML = '<b>✚</b> Mover &nbsp; <b>A</b> Elegir &nbsp; <b>B</b> Volver &nbsp; <b>R</b> Desplazar';
    this.el.after(this.guia);
    menu.alMostrar = () => this.actualiza();
  }
  opciones() { return [...this.el.querySelectorAll('button:enabled, input:enabled')]; }
  actualiza() {
    const cual = this.menu.cual, visible = cual && document.body.dataset.control === 'pad';
    this.guia.hidden = !visible;
    if (!visible || !this.campo?.isConnected) this.cierraTeclado();
    if (!visible) {
      this.elegido?.classList.remove('elegido');
      this.elegido = null; this.pantalla = ''; this.direccion = '';
      return;
    }
    // Los ajustes y la sala regeneran el HTML. Conservar el control seleccionado.
    const misma = cual === this.pantalla;
    this.pantalla = cual;
    const prev = this.elegido?.dataset, opciones = this.opciones();
    const igual = misma && prev && opciones.find(({dataset:d}) =>
      d.a === prev.a && d.v === prev.v && d.i === prev.i);
    const inicial = this.el.querySelector('input.cod, .mapa.si:enabled, .b.p:enabled');
    this.elige(igual || inicial || opciones[0], cual !== 'ayuda');
  }
  elige(el, desplazar = true) {
    this.elegido?.classList.remove('elegido');
    this.elegido = el;
    el?.classList.add('elegido');
    if (desplazar) el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  mueve(dx, dy) {
    const actual = this.elegido;
    if (actual?.type === 'range' && dx) {
      actual.stepUp(dx);
      actual.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (this.menu.cual === 'ayuda') { this.el.scrollTop += dy * this.el.clientHeight * 0.45; return; }
    if (!actual) return;
    const centro = n => {
      const r = n.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const [x, y] = centro(actual);
    let mejor = Infinity, destino;
    for (const n of this.opciones()) {
      const [u, v] = centro(n), a = (u - x) * dx + (v - y) * dy;
      const lateral = Math.abs(dx ? v - y : u - x);
      if (a < 6 || (dx && lateral > 20)) continue;
      const coste = a + 0.12 * lateral;
      if (coste < mejor) { mejor = coste; destino = n; }
    }
    // Al bajar desde la última opción, priorizá jugar sobre el botón Volver.
    if (dy > 0 && destino?.dataset.a === 'volver') destino = destino.parentElement.querySelector('.p:enabled') || destino;
    if (destino) this.elige(destino);
    else if (dy) this.el.scrollTop += dy * 100;
  }
  lee(b, ap, x, y, scroll, dt) {
    if (!this.menu.cual) return;
    if (this.guia.hidden) this.actualiza();
    let dx = b[14] ? -1 : b[15] ? 1 : Math.abs(x) > 0.5 ? Math.sign(x) : 0;
    const dy = b[12] ? -1 : b[13] ? 1 : Math.abs(y) > 0.5 ? Math.sign(y) : 0;
    if (dy) dx = 0;
    const dir = dx + 2 * dy;
    const ahora = performance.now(), mover = dir && (dir !== this.direccion || ahora >= this.repite);
    if (mover) this.repite = ahora + (dir === this.direccion ? 145 : 375);
    this.direccion = dir;
    if (this.campo) {
      if (ap(1)) this.cierraTeclado();
      else if (ap(9)) this.acepta();
      else if (ap(2)) this.escribe('Borrar');
      else if (ap(0)) this.escribe(this.letras[this.pos]);
      else if (mover) this.marca(this.pos + dy * 9 + dx);
      return;
    }
    if (scroll) this.el.scrollTop += scroll * dt * 720;
    if (ap(1) || (ap(9) && this.menu.cual === 'pausa')) {
      this.el.querySelector('[data-a="seguir"],[data-a="volver"],[data-a="pausa"],[data-a="salir"]')?.click();
    } else if (ap(0) && this.elegido) {
      if (this.elegido.type === 'text') this.abreTeclado(this.elegido);
      else this.elegido.click();
    } else if (mover) this.mueve(dx, dy);
  }
  // Sin depender de que el navegador abra el teclado virtual por un clic sintético.
  abreTeclado(campo) {
    this.campo = campo; this.texto = campo.value;
    this.letras = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
    if (campo.id === 'nom') this.letras.push('Ñ', 'Espacio');
    this.letras.push('Borrar', 'Listo');
    this.panel = document.createElement('div');
    this.panel.id = 'teclado-pad';
    this.panel.innerHTML = '<div><output></output><section></section><p>A Elegir · X Borrar · B Cancelar · Start Listo</p></div>';
    this.teclas = this.letras.map(t => {
      const b = document.createElement('button'); b.textContent = t;
      if (t === 'Espacio') b.className = 'espacio';
      this.panel.querySelector('section').append(b);
      return b;
    });
    this.guia.after(this.panel);
    this.marca(0);
  }
  marca(i) {
    this.teclas[this.pos]?.classList.remove('elegido');
    this.pos = Math.max(0, Math.min(i, this.letras.length - 1));
    this.teclas[this.pos].classList.add('elegido');
    this.teclas[this.pos].scrollIntoView({ block: 'nearest' });
    this.panel.querySelector('output').textContent = this.texto || (this.campo.id === 'nom' ? 'Tu nombre' : 'Código de sala');
  }
  escribe(t) {
    if (t === 'Listo') { this.acepta(); return; }
    if (t === 'Borrar') this.texto = [...this.texto].slice(0, -1).join('');
    else if (this.texto.length < this.campo.maxLength) this.texto += t === 'Espacio' ? ' ' : t;
    this.marca(this.pos);
  }
  acepta() {
    const campo = this.campo;
    campo.value = this.texto;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    this.cierraTeclado();
    if (campo.dataset.ok) this.elige(this.el.querySelector('[data-a="entrar"]'));
  }
  cierraTeclado() {
    this.panel?.remove(); this.panel = null; this.campo = null; this.teclas = null;
  }
}

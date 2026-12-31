// El canal común de una sala. Los servicios públicos y gratuitos solo presentan a los jugadores; después cada invitado
// se conecta directo con quien creó la sala (ver directo.js). Se usan varios a la vez, por si alguno no anda.
import { cifra, clavesDeSala, descifra } from './cifrado.js';
import { nuevoId } from './codigos.js';
import { Relevo } from './relevo.js';
import { SERVICIOS } from './servicios.js';
const RECUERDA = 900; // mensajes, para no atender dos veces el que llega por dos servicios

export class Canal {
  // alLlegar(mensaje). alCambiar(cuántos servicios andan)
  constructor(codigo, yo, alLlegar, alCambiar) {
    this.yo = yo;
    this.fin = false;
    this.relevos = [];
    this.vistos = new Set();
    this.via = {}; // por qué servicio llegó lo último de cada uno
    if (window.CO_LOCAL) return;
    this.cola = Promise.resolve(); // se atienden de a uno, en orden
    this.listo = clavesDeSala(codigo).then(({ tema, clave }) => {
      if (this.fin) return;
      this.clave = clave;
      this.tema = tema;
      const andan = () => alCambiar(this.relevos.filter((r) => r.ok).length);
      this.relevos = SERVICIOS.map((url, k) => new Relevo(url, tema, (b) => this.encola(b, alLlegar, k), andan));
    });
    this.despierta = () => {
      if (document.visibilityState === 'visible') this.relevos.forEach((r) => r.revive());
    };
    document.addEventListener('visibilitychange', this.despierta);
    addEventListener('online', this.despierta);
  }

  encola(b, alLlegar, k) {
    this.cola = this.cola.then(() => this.llega(b, alLlegar, k)).catch(() => {});
  }
  async llega(b, alLlegar, k) {
    if (this.fin || b.length < 30 || b.length > 200000) return;
    let m;
    try {
      m = await descifra(this.clave, b);
    } catch {
      return; // no es de esta sala
    }
    if (!m || m.d === this.yo || this.vistos.has(m.i)) return;
    this.vistos.add(m.i);
    if (this.vistos.size > RECUERDA) this.vistos.delete(this.vistos.values().next().value);
    if (m.p && m.p !== this.yo) return;
    this.via[m.d] = k;
    await alLlegar(m);
  }

  // porUno: alcanza con mandarlo por el servicio que ya funcionó con esa persona
  async mandar(m, porUno) {
    if (window.CO_LOCAL) return;
    await this.listo;
    if (this.fin) return;
    const b = await cifra(this.clave, { ...m, i: nuevoId(), d: this.yo });
    const conocido = porUno && this.relevos[this.via[m.p]];
    if (conocido && conocido.ok) conocido.mandar(b);
    else this.relevos.forEach((r) => r.mandar(b));
  }
  cerrar() {
    this.fin = true;
    if (window.CO_LOCAL) return;
    document.removeEventListener('visibilitychange', this.despierta);
    removeEventListener('online', this.despierta);
    this.relevos.forEach((r) => r.cerrar());
  }
}

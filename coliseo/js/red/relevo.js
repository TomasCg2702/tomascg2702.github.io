// Conexión con uno de los servicios públicos que presentan a los jugadores.
// Es un cliente MQTT 3.1.1 mínimo sobre WebSocket: conectar, suscribirse, publicar y latir.
import { nuevoId } from './codigos.js';
import { Latido } from './latido.js';

const CONECTAR = 0x10;
const PUBLICAR = 0x30;
const SUSCRIBIR = 0x82;
const LATIR = 0xc0;
const LLEGA = { CONECTADO: 2, PUBLICADO: 3, SUSCRIPTO: 9 };
const ESPERA_MIN = 900; // ms entre reintentos
const ESPERA_MAX = 25000;

const aBytes = new TextEncoder();
function texto(s) {
  const b = aBytes.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}
function paquete(tipo, cabeza, cuerpo = new Uint8Array(0)) {
  let falta = cabeza.length + cuerpo.length;
  const largo = [];
  do {
    let b = falta % 128;
    falta = falta >> 7;
    if (falta) b |= 128;
    largo.push(b);
  } while (falta);
  const r = new Uint8Array(1 + largo.length + cabeza.length + cuerpo.length);
  r[0] = tipo;
  r.set(largo, 1);
  r.set(cabeza, 1 + largo.length);
  r.set(cuerpo, 1 + largo.length + cabeza.length);
  return r;
}

export class Relevo {
  // alLlegar(bytes): un mensaje. alCambiar(): se conectó o se cayó
  constructor(url, tema, alLlegar, alCambiar) {
    Object.assign(this, { url, tema, alLlegar, alCambiar });
    this.ok = false;
    this.fin = false;
    this.espera = ESPERA_MIN;
    this.sobra = new Uint8Array(0); // pedazo de paquete que quedó sin leer
    this.ultimo = 0;
    this.abre();
  }

  abre() {
    Latido.no(this.reintento);
    if (this.fin) return;
    let ws;
    try {
      ws = new WebSocket(this.url, 'mqtt');
    } catch {
      this.abreMasTarde();
      return;
    }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    this.sobra = new Uint8Array(0);
    this.limite = Latido.una(9000, () => {
      if (!this.ok) this.cierraSocket(ws);
    });
    ws.onopen = () => ws.send(paquete(CONECTAR, [...texto('MQTT'), 4, 2, 0, 40, ...texto('co' + nuevoId())]));
    ws.onmessage = (e) => {
      this.ultimo = Date.now();
      this.lee(new Uint8Array(e.data));
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      Latido.no(this.limite);
      Latido.no(this.pulso);
      if (this.ok) {
        this.ok = false;
        this.alCambiar();
      }
      this.abreMasTarde();
    };
    ws.onerror = () => {};
  }
  cierraSocket(ws) {
    try {
      if (ws) ws.close();
    } catch {}
  }
  abreMasTarde() {
    if (this.fin) return;
    Latido.no(this.reintento);
    this.reintento = Latido.una(this.espera * (0.7 + Math.random() * 0.6), () => this.abre());
    this.espera = Math.min(ESPERA_MAX, this.espera * 1.8);
  }

  // junta los pedazos que llegan y saca de a un paquete entero
  lee(nuevo) {
    const todo = new Uint8Array(this.sobra.length + nuevo.length);
    todo.set(this.sobra);
    todo.set(nuevo, this.sobra.length);
    let p = 0;
    while (p + 2 <= todo.length) {
      let largo = 0;
      let peso = 1;
      let q = p + 1;
      let b;
      do {
        if (q >= todo.length) {
          this.sobra = todo.slice(p);
          return;
        }
        b = todo[q++];
        largo += (b & 127) * peso;
        peso *= 128;
      } while (b & 128);
      if (q + largo > todo.length) break;
      this.trata(todo[p] >> 4, todo.subarray(q, q + largo));
      p = q + largo;
    }
    this.sobra = todo.slice(p);
  }
  trata(tipo, cuerpo) {
    if (tipo === LLEGA.CONECTADO) {
      if (cuerpo[1] !== 0) this.ws.close();
      else this.ws.send(paquete(SUSCRIBIR, [0, 1, ...texto(this.tema), 0]));
    } else if (tipo === LLEGA.SUSCRIPTO) {
      Latido.no(this.limite);
      this.ok = true;
      this.espera = ESPERA_MIN;
      this.alCambiar();
      this.pulso = Latido.cada(20000, () => this.late());
    } else if (tipo === LLEGA.PUBLICADO) {
      const largoTema = (cuerpo[0] << 8) | cuerpo[1];
      this.alLlegar(cuerpo.slice(2 + largoTema));
    }
  }
  late() {
    if (Date.now() - this.ultimo > 65000) {
      this.ws.close();
      return;
    }
    try {
      this.ws.send(paquete(LATIR, []));
    } catch {}
  }

  mandar(b, retener = false) {
    if (!this.ok || this.ws.readyState !== 1) return;
    try {
      this.ws.send(paquete(PUBLICAR | (retener ? 1 : 0), texto(this.tema), b));
    } catch {}
  }
  // al volver a la pestaña o a tener internet: si parece muerto, conecta de nuevo ya
  revive() {
    if (this.fin) return;
    if (this.ok && Date.now() - this.ultimo < 25000 && this.ws.readyState === 1) return;
    this.espera = ESPERA_MIN;
    const viejo = this.ws;
    this.ws = null;
    Latido.no(this.pulso);
    Latido.no(this.limite);
    const estaba = this.ok;
    this.ok = false;
    this.cierraSocket(viejo);
    if (estaba) this.alCambiar();
    this.abre();
  }
  cerrar() {
    this.fin = true;
    Latido.no(this.reintento);
    Latido.no(this.limite);
    Latido.no(this.pulso);
    this.cierraSocket(this.ws);
    this.ok = false;
  }
}

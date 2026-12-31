// Conexión directa entre dos navegadores (WebRTC). Lleva dos canales: uno rápido, que puede perder paquetes, para la
// partida; y uno seguro para el resto.
const HIELO = window.CO_HIELO || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const RETRASO = window.CO_LAG || null; // solo para pruebas: { ms, pierde, varia }
const RAPIDO = 'r';
const SEGURO = 'c';

// espera a que el navegador averigüe por dónde se lo puede encontrar, hasta 2,2 segundos
const juntaCaminos = (pc) =>
  new Promise((listo) => {
    if (pc.iceGatheringState === 'complete') {
      listo();
      return;
    }
    const tope = setTimeout(listo, 2200);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState !== 'complete') return;
      clearTimeout(tope);
      listo();
    });
  });

export class Directo {
  // bin(bytes): llega un paquete. obj(mensaje): llega un mensaje. est(ok): se conectó o se cayó
  constructor({ bin, obj, est }) {
    Object.assign(this, { bin, obj, est });
    this.ok = false;
    this.fin = false;
    const pc = (this.pc = new RTCPeerConnection({ iceServers: HIELO }));
    pc.ondatachannel = (e) => this.usaCanal(e.channel);
    pc.onconnectionstatechange = () => {
      const estado = pc.connectionState;
      if (estado === 'failed' || estado === 'closed') this.seCae();
      else if (estado === 'disconnected' && !this.fin) {
        // puede volver sola: le da un rato
        clearTimeout(this.paciencia);
        this.paciencia = setTimeout(() => {
          if (pc.connectionState !== 'connected') this.seCae();
        }, 3500);
      }
    };
  }
  seCae() {
    if (this.fin) return;
    this.cerrar();
    this.est(false);
  }

  usaCanal(canal) {
    canal.binaryType = 'arraybuffer';
    if (canal.label === RAPIDO) this.rapido = canal;
    else this.seguro = canal;
    canal.onopen = () => {
      const abierto = (c) => c && c.readyState === 'open';
      if (!abierto(this.rapido) || !abierto(this.seguro) || this.ok) return;
      this.ok = true;
      this.est(true);
    };
    canal.onclose = () => this.seCae();
    canal.onmessage = (e) => {
      if (this.fin) return;
      if (typeof e.data !== 'string') {
        this.bin(e.data);
        return;
      }
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      this.obj(m);
    };
  }

  // ---- presentarse: quien entra ofrece, quien creó la sala responde, y quien entra acepta
  async ofrece() {
    this.usaCanal(this.pc.createDataChannel(RAPIDO, { ordered: false, maxRetransmits: 0 }));
    this.usaCanal(this.pc.createDataChannel(SEGURO));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await juntaCaminos(this.pc);
    return this.pc.localDescription.sdp;
  }
  async responde(sdp) {
    await this.pc.setRemoteDescription({ type: 'offer', sdp });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await juntaCaminos(this.pc);
    return this.pc.localDescription.sdp;
  }
  async acepta(sdp) {
    await this.pc.setRemoteDescription({ type: 'answer', sdp });
  }

  // ---- mandar
  mandar(b) {
    if (!RETRASO) {
      this.mandaYa(b);
      return;
    }
    if (Math.random() < (RETRASO.pierde || 0)) return;
    setTimeout(() => this.mandaYa(b), (RETRASO.ms / 2) * (1 + Math.random() * (RETRASO.varia || 0.2)));
  }
  mandaYa(b) {
    if (!this.ok || this.rapido.readyState !== 'open' || this.rapido.bufferedAmount >= 60000) return;
    try {
      this.rapido.send(b);
    } catch {}
  }
  // devuelve si se pudo mandar
  decir(o) {
    if (!this.ok || this.seguro.readyState !== 'open') return false;
    try {
      this.seguro.send(JSON.stringify(o));
      return true;
    } catch {
      return false;
    }
  }
  cerrar() {
    this.fin = true;
    this.ok = false;
    clearTimeout(this.paciencia);
    try {
      this.pc.close();
    } catch {}
  }
}

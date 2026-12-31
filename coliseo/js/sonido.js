// Sonido: grabaciones CC0 para los golpes, y tribuna, aire y tambores hechos en el momento.
const RAIZ = new URL('../assets2/sonidos/', import.meta.url).href;
const LISTA = ['aplausos', 'boton', 'caida-1', 'caida-2', 'caida-3', 'chapa-1', 'chapa-2', 'chapa-3', 'chapa-4', 'choque-1', 'choque-2', 'explota', 'hurra', 'palma-1', 'palma-2', 'palma-3', 'pelotazo-1', 'pelotazo-2', 'pique-1', 'pique-2', 'pique-3', 'pirueta-1', 'pirueta-2', 'salto-1', 'salto-2', 'trueno'];
const r = (a, b) => a + Math.random() * (b - a), al = (n, k) => `${n}-${1 + Math.floor(Math.random() * k)}`;

export class Sonido {
  constructor(vol) { this.vol = vol; this.m = {}; this.ult = {}; this.oreja = { x: 0, y: 0, z: 0, yaw: 0 }; }
  // el navegador solo deja sonar después de un clic
  arranca() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = (this.c = new AC());
    this.sal = c.createDynamicsCompressor(); this.sal.threshold.value = -14; this.sal.ratio.value = 5; this.sal.connect(c.destination);
    this.ef = c.createGain(); this.mu = c.createGain(); this.pu = c.createGain(); for (const g of [this.ef, this.mu, this.pu]) g.connect(this.sal); this.ponVol();
    // eco de piedra
    const n = c.sampleRate * 1.3, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / c.sampleRate * 4.4) * (i < 900 ? 0 : 1); } this.eco = c.createConvolver(); this.eco.buffer = ir; const eg = c.createGain(); eg.gain.value = 0.2; this.eco.connect(eg).connect(this.ef);
    const ru = (this.ruido = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)), d = ru.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // tribuna: ruido con forma de murmullo, que sube cuando pasa algo
    this.murmullo = [[340, 0.8, 0.5], [720, 1.1, 0.34], [1500, 1.4, 0.13]].map(([f, q, g]) => { const s = c.createBufferSource(); s.buffer = ru; s.loop = true; s.playbackRate.value = r(0.6, 0.9); const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const v = c.createGain(); v.gain.value = 0; s.connect(b).connect(v).connect(this.pu); s.start(0, r(0, 2)); return { v, g, b, f }; });
    for (const n of LISTA) fetch(RAIZ + n + '.mp3').then((x) => (x.ok ? x.arrayBuffer() : null)).then((b) => b && c.decodeAudioData(b)).then((b) => { if (!b) return; let p = 0.02; for (const x of b.getChannelData(0)) p = Math.max(p, Math.abs(x)); b.nivel = Math.min(9, 0.75 / p); this.m[n] = b; }).catch(() => {});
  }
  ponVol() { if (!this.c) return; this.ef.gain.value = this.vol.efectos; this.mu.gain.value = this.vol.musica * 0.15; this.pu.gain.value = this.vol.tribuna; }
  // v: volumen, t: tono, p: lugar (sin lugar, suena en el centro)
  toca(n, { v = 1, t = 1, p = null, cada = 0.03, eco = 0.5 } = {}) {
    const c = this.c, b = this.m[n]; if (!c || !b || c.state !== 'running') return; const a = c.currentTime; if (a - (this.ult[n] || 0) < cada) return; this.ult[n] = a;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = t * r(0.95, 1.05); let pan = 0; if (p) { const o = this.oreja, dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, p.y - o.y, dz); v *= 1 / (1 + Math.max(0, d - 3) * 0.13); pan = Math.max(-0.8, Math.min(0.8, (-dx * Math.cos(o.yaw) + dz * Math.sin(o.yaw)) / Math.max(3, d))); } if (v < 0.02) return; g.gain.value = v * b.nivel;
    let fin = s; if (pan && c.createStereoPanner) { const q = c.createStereoPanner(); q.pan.value = pan; s.connect(q); fin = q; } fin.connect(g); g.connect(this.ef); if (eco) { const e = c.createGain(); e.gain.value = eco; g.connect(e).connect(this.eco); } s.start();
  }
  tono(f0, f1, dur, v = 0.2, tipo = 'sine', cuando = 0, sal = this.ef) { const c = this.c; if (!c || c.state !== 'running') return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + cuando; o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(sal); o.start(t); o.stop(t + dur + 0.05); }
  soplo(f0, f1, dur, v, p) { const c = this.c; if (!c || c.state !== 'running') return; if (p) v /= 1 + Math.max(0, Math.hypot(p.x - this.oreja.x, p.y - this.oreja.y, p.z - this.oreja.z) - 3) * 0.13; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.ruido; b.type = 'bandpass'; b.Q.value = 1.2; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(this.ef); s.start(t, r(0, 2)); s.stop(t + dur + 0.05); }
  tambor(t, f, v) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); o.connect(g).connect(this.mu); o.start(t); o.stop(t + 0.45); const s = c.createBufferSource(), b = c.createBiquadFilter(), q = c.createGain(); s.buffer = this.ruido; b.type = 'lowpass'; b.frequency.value = 900; q.gain.setValueAtTime(v * 0.35, t); q.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); s.connect(b).connect(q).connect(this.mu); s.start(t, r(0, 2)); s.stop(t + 0.1); }
  corno(t, f, dur, v) { const c = this.c; for (const [m, k] of [[1, 1], [2, 0.35], [3, 0.16], [1.006, 0.6]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f * m; const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(260, t); b.frequency.linearRampToValueAtTime(900, t + dur * 0.3); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * k, t + 0.09); g.gain.setValueAtTime(v * k, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur); o.connect(b).connect(g).connect(this.mu); o.start(t); o.stop(t + dur + 0.05); } }
  fanfarria() { if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime + 0.05; [[0, 196, 0.22], [0.22, 196, 0.22], [0.44, 261.6, 0.3], [0.74, 329.6, 0.9], [0.74, 196, 0.9]].forEach(([d, f, l]) => this.corno(t + d, f, l, 0.17)); }
  // una pisada en la arena: cada pie que se apoya
  pisada(p, mia, fuerte) { const c = this.c; if (!c || c.state !== 'running') return; let v = (mia ? 0.3 : 0.16) * (fuerte ? 1.5 : 1); v /= 1 + Math.max(0, Math.hypot(p.x - this.oreja.x, p.y - this.oreja.y, p.z - this.oreja.z) - 3) * 0.2; if (v < 0.02) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.ruido; b.type = 'lowpass'; b.frequency.value = r(480, 760) * (fuerte ? 0.7 : 1); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11); s.connect(b).connect(g).connect(this.ef); s.start(t, r(0, 2.5)); s.stop(t + 0.13); }
  // cada cuadro: tribuna y tambores. tension de 0 a 1
  paso(animo, tension, suena) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime; for (const m of this.murmullo) { m.v.gain.setTargetAtTime(m.g * (0.11 + Math.min(1.2, animo) * 0.36), t, 0.18); m.b.frequency.setTargetAtTime(m.f * (1 + animo * 0.25), t, 0.3); }
    if (!suena) { this.prox = 0; return; } const paso = 60 / (92 + tension * 34) / 2; if (!this.prox || this.prox < t - 0.5) { this.prox = t + 0.1; this.i = 0; }
    while (this.prox < t + 0.15) { const i = this.i++ % 16, p = tension > 0.55 ? [1, 0, 0.5, 0.35, 0.9, 0, 0.5, 0.6, 1, 0.3, 0.5, 0.35, 0.9, 0.5, 0.6, 0.75] : [1, 0, 0, 0.3, 0.6, 0, 0, 0, 0.9, 0, 0.3, 0, 0.6, 0, 0.4, 0]; if (p[i]) this.tambor(this.prox, i % 4 ? 92 : 58, p[i] * 0.5); if (i === 0 && this.i % 64 === 1) this.corno(this.prox, tension > 0.55 ? 110 : 98, paso * 7, 0.055); this.prox += paso; }
  }
  suceso(e, yo) {
    const p = e, mio = e.a === yo || e.b === yo ? 1 : 0.72, T = (n, o = {}) => this.toca(n, { p, ...o, v: (o.v ?? 1) * mio });
    switch (e.k) {
      case 'golpe': T(al('palma', 3), { v: 0.55, t: 0.72 }); T(al('pique', 3), { v: 0.6, t: 0.9 }); break;
      case 'golpazo': case 'patada': T(al('pelotazo', 2), { v: 1, t: 0.95 }); T(al('palma', 3), { v: 0.6, t: 0.55 }); break;
      case 'armazo': T(al('chapa', 4), { v: 0.6, t: 0.8 }); T(al('pelotazo', 2), { v: 0.8, t: 1.05 }); break;
      case 'barra': T(al('choque', 2), { v: 0.9, t: 1.05 }); this.tono(190, 70, 0.35, 0.16 * mio, 'triangle'); break;
      case 'pinchos': T(al('chapa', 4), { v: 0.7, t: 1.25 }); T(al('pelotazo', 2), { v: 0.6 }); break;
      case 'nocaut': T('pelotazo-2', { v: 1, t: 0.7 }); this.toca('hurra', { v: 0.32, cada: 2.5 }); break;
      case 'caida': T(al('caida', 3), { v: 1, t: 0.8 }); T(al('pique', 3), { v: 0.8, t: 0.7 }); break;
      case 'cae': if (e.v > 4.5) T(al('caida', 3), { v: Math.min(0.8, e.v * 0.06), t: 1 }); break;
      case 'salta': T(al('salto', 2), { v: 0.22, eco: 0.1 }); break;
      case 'aire': case 'zumba': this.soplo(500, e.k === 'zumba' ? 1700 : 1200, 0.17, 0.42 * mio, p); break;
      case 'plancha': case 'lanza': T(al('pirueta', 2), { v: 0.7 }); break;
      case 'agarra': T(al('palma', 3), { v: 0.3, t: 0.6 }); break;
      case 'manotazo': T(al('palma', 3), { v: 0.2, t: 0.5 }); break;
      case 'levanta': this.soplo(240, 700, 0.3, 0.2 * mio, p); break;
      case 'zafa': case 'resbala': T(al('pirueta', 2), { v: 0.5, t: 1.3 }); break;
      case 'toma': T(al('chapa', 4), { v: 0.4, t: 1.5 }); break;
      case 'metal': T(al('chapa', 4), { v: 0.6, t: 1.2 }); break;
      case 'seRompeArma': T(al('choque', 2), { v: 0.7, t: 1.4 }); break;
      case 'madera': T(al('pique', 3), { v: 0.6, t: 0.6 }); break;
      case 'rompe': T(al('choque', 2), { v: 0.85, t: e.v === 1 ? 1.7 : e.v === 2 ? 0.7 : 0.9 }); if (e.v === 2) T(al('chapa', 4), { v: 0.7, t: 0.7 }); break;
      case 'tropieza': T(al('pirueta', 2), { v: 0.45, t: 0.7 }); break;
      case 'patina': this.soplo(1400, 420, 0.4, 0.4 * mio, p); this.tono(620, 240, 0.32, 0.08 * mio, 'triangle'); break;
      case 'pisoton': T(al('pelotazo', 2), { v: 0.95, t: 0.75 }); T(al('caida', 3), { v: 0.6, t: 0.9 }); break;
      case 'zancadilla': T(al('pirueta', 2), { v: 0.6, t: 0.9 }); break;
      case 'tronco': T(al('choque', 2), { v: 1, t: 0.75 }); T(al('pelotazo', 2), { v: 0.8, t: 0.8 }); break;
      case 'troncoAviso': if (this.c?.state === 'running') this.corno(this.c.currentTime + 0.02, 147, 0.5, 0.1); break;
      case 'troncoSale': T('choque-2', { v: 0.9, t: 0.6 }); this.soplo(120, 200, 2.2, 0.5, null); break;
      case 'saltaTronco': this.tono(520, 780, 0.14, 0.1 * mio, 'triangle'); this.toca('aplausos', { v: 0.22, cada: 1.5 }); break;
      case 'sismoAviso': T('trueno', { v: 0.6, t: 0.6, p: null }); break;
      case 'sismo': this.toca('trueno', { v: 1.1, t: 0.5 }); this.soplo(90, 60, 2.6, 0.9, null); break;
      case 'aguanto': if (e.b === yo) this.toca('aplausos', { v: 0.3, cada: 1 }); break;
      case 'prende': this.soplo(500, 1800, 0.7, 0.5, p); T('explota', { v: 0.25, t: 1.7 }); break;
      case 'arde': this.soplo(900, 2600, 0.8, 0.5, p); this.toca('hurra', { v: 0.25, cada: 2 }); break;
      case 'bebe': for (let k = 0; k < 4; k++) this.tono(210 + k * 24, 320 + k * 30, 0.09, 0.14 * mio, 'sine', k * 0.13); break;
      case 'furia': this.toca('hurra', { v: 0.8 }); this.fanfarria(); break;
      case 'cesar': this.tono(784, 790, 0.14, 0.1, 'triangle'); this.tono(1047, 1050, 0.3, 0.1, 'triangle', 0.12); this.toca('aplausos', { v: 0.35, cada: 1.5 }); break;
      case 'mecha': this.soplo(3000, 5200, 1.2, 0.09, p); break;
      case 'bum': T('explota', { v: 1.25 }); T('trueno', { v: 0.5, t: 1.2 }); break;
      case 'lava': this.soplo(900, 200, 1.1, 0.5, p); T('explota', { v: 0.35, t: 0.7 }); this.toca('hurra', { v: 0.4, cada: 2 }); break;
      case 'corona': this.tono(660, 670, 0.16, 0.14, 'triangle'); this.tono(880, 890, 0.16, 0.14, 'triangle', 0.1); this.tono(1320, 1330, 0.4, 0.14, 'triangle', 0.2); break;
      case 'coronaCae': T(al('chapa', 4), { v: 0.6, t: 1.8 }); break;
      case 'punto': if (e.a === yo) this.tono(990, 1000, 0.1, 0.07, 'triangle'); else this.tono(300, 295, 0.1, 0.05, 'triangle'); break;
      case 'catapulta': T('choque-1', { v: 0.8, t: 0.7 }); T(al('pirueta', 2), { v: 1, t: 0.7 }); break;
      case 'tiembla': T('trueno', { v: 0.35, t: 1.6, cada: 0.3 }); break;
      case 'cayoBaldosa': T('explota', { v: 0.5, t: 0.6 }); break;
      case 'campana': [1, 2.0, 2.4, 3.0, 4.1, 5.4].forEach((k, i) => this.tono(294 * k, 292 * k, 2.6 - i * 0.35, 0.2 / (1 + i * 0.7), 'sine')); T(al('chapa', 4), { v: 0.8, t: 0.6, p: null }); this.toca('hurra', { v: 0.45, cada: 1.5 }); break;
      case 'lavaSube': this.toca('trueno', { v: 0.9, t: 0.6 }); this.soplo(120, 380, 2.4, 0.8, null); if (this.c?.state === 'running') this.corno(this.c.currentTime + 0.05, 98, 1.6, 0.11); break;
      case 'tonel': T(al('pique', 3), { v: 0.6, t: 0.5 }); break;
      case 'columna': this.soplo(300, 1200, 0.8, 0.35, p); break;
      case 'sogaArde': this.soplo(900, 2400, 0.7, 0.35, p); break;
      case 'sogaCorta': T(al('choque', 2), { v: 0.6, t: 1.6 }); break;
      case 'cofre': this.tono(1175, 1180, 0.12, 0.07, 'triangle'); this.tono(1568, 1570, 0.22, 0.07, 'triangle', 0.09); break;
      case 'entrega': [660, 880, 1100, 1320].forEach((h, i) => this.tono(h, h * 1.01, 0.18, 0.13 * mio, 'triangle', i * 0.08)); this.toca('aplausos', { v: 0.4, cada: 1 }); break;
      case 'pasaBomba': T(al('palma', 3), { v: 0.8, t: 0.8 }); this.tono(e.b === yo ? 220 : 440, e.b === yo ? 440 : 330, 0.22, 0.16 * mio, 'square'); break;
      case 'exploto': this.toca('hurra', { v: 0.55, cada: 1 }); break;
      case 'pinchosSalen': T('chapa-2', { v: 0.28, t: 1.7, cada: 0.1 }); break;
      case 'tic': this.tono(330, 325, 0.16, 0.16, 'square'); break;
      case 'empieza': this.tono(660, 655, 0.45, 0.18, 'square'); this.toca('hurra', { v: 0.35 }); break;
      case 'ronda': case 'victoria': this.toca('hurra', { v: 0.7 }); this.toca('aplausos', { v: 0.5 }); this.fanfarria(); break;
      default:
    }
  }
}

// Los mapas. La misma lista de piezas arma los choques y el dibujo: lo que se ve es exactamente lo que se toca.
import { V } from './math.js';
import { caja, cil, bloque, tablon } from './piezas.js';
import { MINIMAPAS } from './minimapas.js';

const N1 = 1.2, N2 = 3.1, N3 = 5.0, R1 = 6.4, R2 = 3.9, R3 = 2.05;

const torre = {
  id: 'torre', nombre: 'La Torre de la Corona', corto: 'La Torre', modo: 'corona',
  objetivo: 'Trepá la torre, ponete la corona y aguantá arriba',
  radio: 16, piso: 0, muere: -4, sismo: true, nArmas: 4, lluvia: { arma: 9, armas: 5, cosa: 11 },
  niveles: { N1, N2, N3, R1, R2, R3 },
  piezas: [
    bloque(0, 0, R1, R1, -0.3, N1, 'piedra'),
    bloque(0, 0, R2, R2, N1, N2, 'piedra2'),
    bloque(0, 0, R3, R3, N2, N3, 'marmol'),
    // escaleras del suelo al primer nivel (norte y sur)
    ...[1, -1].flatMap((s) => [0, 1, 2].map((k) => bloque(0, s * (R1 + 0.25 + (2 - k) * 0.5), 1.5, 0.25, -0.2, 0.3 * (k + 1), 'marmol'))),
    // tablones del primero al segundo (este y oeste)
    tablon(R2 + 0.55, N1, -3.3, R2 + 0.55, N2, 2.7, 1.0), tablon(-R2 - 0.55, N1, 3.3, -R2 - 0.55, N2, -2.7, 1.0),
    caja(R2 + 0.55, N2 - 0.09, 3.2, 0.5, 0.09, 0.55, 'madera'), caja(-R2 - 0.55, N2 - 0.09, -3.2, 0.5, 0.09, 0.55, 'madera'),
    // cajones para dar el último salto (sur y norte)
    bloque(2.95, 0, 0.6, 0.6, N2, N2 + 0.95, 'cajon'), bloque(-2.95, 0, 0.6, 0.6, N2, N2 + 0.95, 'cajon'),
    // pedestal de la corona
    cil(0, N3 + 0.4, 0, 0.34, 0.4, 'marmol'),
    // columnas rotas en la arena: refugio y munición de tropezones
    ...[[10.3, 7.6, 1.5], [-10.4, 7.8, 0.8], [-10.2, -7.8, 1.7], [10.4, -7.4, 0.7]].map(([x, z, h]) => cil(x, h / 2 - 0.1, z, 0.55, h / 2 + 0.1, 'marmol')),
  ],
  pinchos: [[0, N1, 5.15], [0, N1, -5.15], [5.2, N1, -4.7], [-5.2, N1, 4.7]].map(([x, y, z], i) => ({ p: V(x, y, z), r: 0.8, fase: i * 1.7 })),
  catapultas: [{ p: V(11.6, 0, 0), a: V(1.1, N3 + 0.7, 0) }, { p: V(-11.6, 0, 0), a: V(-1.1, N3 + 0.7, 0) }],
  tronco: { x: 8, largo: 1.2, r: 0.27, desde: 12.6, vel: 6 }, // rueda por los costados de la torre
  // cuelgan de los cables del velario: [x, alto del cable, z, largo]. Dos llegan al primer piso, dos a la arena
  sogas: [[3, 10.4, 5, 8], [-3, 10.4, -5, 8], [7, 10.4, -2.2, 9.1], [-7, 10.4, 2.2, 9.1]],
  barra: { p: V(0, N3 + 0.42, 0), r0: 0.36, r1: 2.7, brazos: 1, vel: 1.05, acel: 0, desde: 4 },
  corona: V(0, N3 + 0.95, 0),
  salidas: [[0, 12], [0, -12], [8.5, 8.5], [-8.5, -8.5], [-8.5, 8.5], [8.5, -8.5]].map(([x, z]) => V(x * 0.95, 0, z * 0.95)),
  cosas: [
    ['barril', 7.6, 0, 9.4], ['barril', -7.9, 0, 9.2], ['barril', 13, 0, 4], ['barril', -13, 0, -4], ['bomba', 3.4, N1, 5.2], ['bomba', -3.4, N1, -5.2],
    ['cajon', 5.4, N1, 2.4], ['cajon', -5.4, N1, -2.4], ['cajon', 12.4, 0, -6], ['cajon', -12.4, 0, 6],
    ['anfora', 3.2, N2, 3.3], ['anfora', -3.2, N2, -3.3], ['anfora', 5.6, N1, 5.6], ['anfora', -5.6, N1, -5.6], ['anfora', 5.6, N1, -5.8], ['anfora', -5.6, N1, 5.8],
    ['brasero', 3.3, N2, -3.3], ['brasero', -3.3, N2, 3.3], ['brasero', 3.6, 0, 11.6], ['brasero', -3.6, 0, -11.6], ['vino', 11, 0, 9], ['vino', -11, 0, -9],
  ],
  armas: [[4.5, 0, 9.5], [-4.5, 0, -9.5], [12.5, 0, 7], [-12.5, 0, -7], [2.6, N1, -5.4], [-2.6, N1, 5.4], [0, N2, 3.1], [0, N2, -3.1]].map((a) => V(...a)),
  // puntos de ruta para los bots: [x,y,z, vecinos]
  ruta: {
    nodos: {
      n: [0, 0, 9.2], s: [0, 0, -9.2], e: [9.2, 0, 0], o: [-9.2, 0, 0], ne: [8.4, 0, 7.4], no: [-8.4, 0, 7.4], se: [8.4, 0, -7.4], so: [-8.4, 0, -7.4],
      n1: [1.6, N1, 5.4], s1: [-1.6, N1, -5.4], ce: [5.7, N1, -3.4], co: [-5.7, N1, 3.4], pe: [R2 + 0.55, N1, -3.8], po: [-R2 - 0.55, N1, 3.8], nn: [4.9, N1, 5.4], ss: [-4.9, N1, -5.4], nnn: [-3.6, N1, 5.4], sss: [3.6, N1, -5.4],
      te: [R2 + 0.55, N2, 3.2], to: [-R2 - 0.55, N2, -3.2], e2: [3, N2, 2.4], o2: [-3, N2, -2.4], xe: [2.95, N2 + 0.95, 0], xo: [-2.95, N2 + 0.95, 0],
      cima: [1.15, N3, 0.9], cimb: [-1.15, N3, -0.9], ke: [10.7, 0, 0], ko: [-10.7, 0, 0],
    },
    lados: ['n-ne', 'ne-e', 'e-se', 'se-s', 's-so', 'so-o', 'o-no', 'no-n', 'n>n1', 'n1>n', 's>s1', 's1>s', 'n1-nn', 'n1-nnn', 'nnn-co', 's1-ss', 's1-sss', 'sss-ce', 'nn>ne', 'ss>so', 'ce-pe', 'co-po', 'pe>te', 'po>to', 'te>e2', 'to>o2', 'e2-xe', 'o2-xo', 'xe>cima', 'xo>cimb', 'e-ke', 'o-ko'],
  },
};

// ---- El Foso: baldosas que se caen sobre lava. El último en pie gana la ronda.
function baldosas() {
  const r = [];
  const cuna = (r0, r1, n, anillo) => {
    const sep = 0.03 / (r0 + r1); // rendija de 3 cm: se ve, pero nadie se cae por ahí
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2 + sep, a1 = ((k + 1) / n) * Math.PI * 2 - sep, pts = [];
      for (const a of [a0, (a0 + a1) / 2, a1]) for (const rr of [r0 + 0.025, r1 - 0.025]) pts.push([Math.sin(a) * rr, Math.cos(a) * rr]);
      const c = [Math.sin((a0 + a1) / 2) * (r0 + r1) / 2, Math.cos((a0 + a1) / 2) * (r0 + r1) / 2];
      r.push({ id: r.length, anillo, c: V(c[0], -0.35, c[1]), pts: pts.map(([x, z]) => [x - c[0], z - c[1]]), alto: 0.35, a0, a1, r0, r1 });
    }
  };
  const p = []; for (let k = 0; k < 16; k++) p.push([Math.sin(k / 16 * Math.PI * 2) * 2.95, Math.cos(k / 16 * Math.PI * 2) * 2.95]);
  r.push({ id: 0, anillo: 0, c: V(0, -0.35, 0), pts: p, alto: 0.35, r0: 0, r1: 2.95 });
  cuna(3, 5.7, 8, 1); cuna(5.7, 8.4, 12, 2);
  return r;
}
const foso = {
  id: 'foso', nombre: 'El Foso de Vulcano', corto: 'El Foso', modo: 'foso',
  objetivo: 'Tirá a todos a la lava. El último en pie gana la ronda',
  radio: 15, piso: -7, muere: -4.6, sismo: true, reparto: 'ronda', nArmas: 2, lluvia: { arma: 11, armas: 3, cosa: 9 },
  piezas: [cil(0, 0.4, 0, 0.42, 0.45, 'marmol')],
  baldosas: baldosas(),
  pinchos: [], catapultas: [],
  sogas: [0, 1, 2, 3].map((k) => { const a = (k + 0.5) / 4 * Math.PI * 2; return [Math.sin(a) * 6.8, 8.6, Math.cos(a) * 6.8, 6.7]; }),
  barra: { p: V(0, 0.44, 0), r0: 0.45, r1: 8.2, brazos: 2, altos: [0, 1.2], vel: 0.75, acel: 0.012, desde: 14, max: 2.1 },
  salidas: [0, 1, 2, 3, 4, 5].map((k) => { const a = k / 6 * Math.PI * 2; return V(Math.sin(a) * 5.4, 0, Math.cos(a) * 5.4); }),
  cosas: [['barril', 3.4, 0, 6.6], ['barril', -3.4, 0, -6.6], ['bomba', 6.8, 0, -3], ['cajon', -6.8, 0, 3], ['anfora', 2, 0, -2.1], ['anfora', -2, 0, 2.1], ['brasero', 4.9, 0, 4.9], ['brasero', -4.9, 0, -4.9]],
  armas: [[0, 0, 7.2], [0, 0, -7.2], [7.2, 0, 0.8], [-7.2, 0, -0.8]].map((a) => V(...a)),
};

export const MAPAS = { torre, foso, ...MINIMAPAS };
export const JUEGOS = ['subida', 'muralla', 'lianas', 'torre', 'foso', 'botin', 'papa']; // en el orden en que se muestran

// de dónde sale cada uno: enfrentados o repartidos en ronda, y rotando de una ronda a la otra
export function salidaDe(m, n, i, ronda = 1) {
  const r = m.reparto === 'ronda', uso = m.reparto === 'fila' ? m.salidas.slice(0, n).map((_, k) => k) : n <= 2 ? [0, r ? 3 : 1] : n === 3 ? (r ? [0, 2, 4] : [0, 3, 5]) : [0, 1, 2, 3, 4, 5];
  return m.salidas[uso[(i + ronda - 1) % uso.length] % m.salidas.length];
}

export const ARMAS = {
  martillo: { nombre: 'Martillo de guerra', daño: 30, empuje: 10.5, ritmo: 0.72, largo: 0.8, usos: 6, malla: 'ornate_war_hammer' },
  maza: { nombre: 'Maza', daño: 24, empuje: 7.6, ritmo: 0.95, largo: 0.62, usos: 7, malla: 'ornate_medieval_mace' },
  sable: { nombre: 'Sable', daño: 21, empuje: 4.6, ritmo: 1.2, largo: 0.85, usos: 8, malla: 'wooden_handle_saber' },
  estoque: { nombre: 'Espada larga', daño: 23, empuje: 5, ritmo: 1.05, largo: 0.98, usos: 8, malla: 'antique_estoc' },
  hacha: { nombre: 'Hacha', daño: 25, empuje: 6.4, ritmo: 0.95, largo: 0.72, usos: 7, malla: 'wooden_axe' },
  daga: { nombre: 'Daga', daño: 15, empuje: 2.6, ritmo: 1.65, largo: 0.36, usos: 10, malla: 'ornate_medieval_dagger' },
  banqueta: { nombre: 'Banqueta', daño: 17, empuje: 9, ritmo: 0.9, largo: 0.45, usos: 3, malla: 'wooden_stool_01' },
};
export const TIPOS_ARMA = Object.keys(ARMAS);
export const COSAS = {
  barril: { radio: 0.42, masa: 26, vida: 4, daño: 24, empuje: 7 },
  bomba: { radio: 0.42, masa: 24, vida: 3, daño: 18, empuje: 6 },
  cajon: { radio: 0.4, masa: 16, vida: 3, daño: 20, empuje: 6 },
  anfora: { radio: 0.26, masa: 5, vida: 1, daño: 16, empuje: 4 },
  arma: { radio: 0.25, masa: 4, vida: 99, daño: 0, empuje: 0 },
  brasero: { radio: 0.36, masa: 15, vida: 1, daño: 14, empuje: 5 },
  vino: { radio: 0.18, masa: 2, vida: 99, daño: 0, empuje: 0 },
  tesoro: { radio: 0.36, masa: 15, vida: 999, daño: 18, empuje: 6 },
};
export const TIPOS_COSA = Object.keys(COSAS);

// Los escenarios de los minijuegos.
import { V } from './math.js';
import { caja, cil, bloque, tablon, viga, ronda } from './piezas.js';

const nada = { pinchos: [], catapultas: [], sogas: [], cosas: [], armas: [] };
const AB = (s) => (s > 0 ? 'A' : 'B');
const lado = (s, u, d) => (s === 0 ? [u, d] : s === 1 ? [d, -u] : s === 2 ? [-u, -d] : [-d, u]); // la misma cornisa, girada un cuarto de vuelta

// ---- La Subida: diez cornisas en caracol, la lava que viene de abajo y una campana en la punta
const subida = (() => {
  const C = 2.4, F = 4.1, PASO = 1.95, N = 10, H = PASO * N + 1.8, piezas = [bloque(0, 0, C, C, -0.4, H, 'piedra')], nodos = {}, lados = [], medio = (C + F) / 2;
  for (let k = 1; k <= N; k++) {
    const s = (k - 1) % 4, y = k * PASO, a = lado(s, -C, C), b = lado(s, F, F), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
    piezas.push(bloque((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, k === 1 ? -0.4 : y - 0.8, y, k % 2 ? 'piedra2' : 'marmol'));
    for (const [n, u] of [['a', -1.6], ['m', 0.7], ['c', 3.25]]) { const p = lado(s, u, medio); nodos[n + k] = [p[0], y, p[1]]; }
    lados.push(`a${k}-m${k}`, `m${k}-c${k}`); if (k > 1) lados.push(`c${k - 1}>a${k}`);
  }
  ronda(8, 7.6).forEach((p, k) => { nodos['g' + k] = [p.x, 0, p.z]; lados.push(`g${k}-g${(k + 1) % 8}`); });
  nodos.b = [0.7, 0, 5.4]; nodos.t = [1.5, H, -0.4]; nodos.fin = [0, H, 0]; lados.push('g0-b', 'g1-b', 'b>m1', `m${N}>t`, 't-fin');
  // cada soga cuelga de una viga y se saltea cuatro cornisas
  const sogas = [[0, 12.4, 5.3, 9.9], [5.3, 14.3, 0, 9.6], [0, 8.6, -5.3, 7.9], [-5.3, 18.2, 0, 9.7], [2.6, 20.1, 5.3, 9.6], [0, 16.4, -5.3, 9.6]];
  piezas.push(viga(0, C, 0, 5.5, 12.4), viga(C, 0, 5.5, 0, 14.3), viga(0, -C, 0, -5.5, 8.6), viga(-C, 0, -5.5, 0, 18.2), viga(2.2, C, 2.6, 5.5, 20.1), viga(0, -C, 0, -5.5, 16.4));
  for (const [x, z, h] of [[9.6, 8.2, 1.4], [-9.8, 8, 0.8], [-9.6, -8.2, 1.6], [9.8, -8, 0.7]]) piezas.push(cil(x, h / 2 - 0.1, z, 0.55, h / 2 + 0.1, 'marmol'));
  return {
    ...nada, id: 'subida', nombre: 'La Subida', corto: 'La Subida', muro: 19.6, modo: 'subida', objetivo: 'La lava sube. Tocá la campana de la punta antes que nadie',
    radio: 15, piso: 0, muere: -4, alto: H, piezas, sogas, vigas: true, reparto: 'ronda', lejos: true,
    nucleo: C, paso: PASO, campana: V(0, H, 0), lava: { desde: 4, vel: 0.2, sigue: 0.13, a: 3, max: 1 },
    catapultas: [{ p: V(11, 0, 2.2), a: V(3.3, PASO * 2 + 0.6, -0.6) }, { p: V(-11, 0, -2.2), a: V(-3.3, PASO * 4 + 0.6, 0.6) }],
    salidas: ronda(6, 9.4, 0.26), cosas: [['barril', 6.4, 0, 9.6], ['barril', -6.4, 0, -9.6], ['anfora', 3.2, PASO * 2, -2.6], ['anfora', -2.9, PASO * 3, -3.3], ['barril', -3.3, PASO * 4, 2.6], ['anfora', 3, PASO * 5, 3.3], ['barril', 3.3, PASO * 6, -2.6]],
    ruta: { nodos, lados },
  };
})();

// ---- La Muralla: seis escalones de casi dos metros y barriles que caen desde arriba
const muralla = (() => {
  const PASO = 1.9, N = 6, F = 1.3, W = 7, H = PASO * N, zf = (k) => 1.4 - F * (k - 1), piezas = [], nodos = {}, lados = [], cols = [-5.2, -1.75, 1.75, 5.2];
  for (let k = 1; k <= N; k++) piezas.push(bloque(0, (zf(k) - 10) / 2, W, (zf(k) + 10) / 2, k === 1 ? -0.4 : PASO * (k - 1), PASO * k, k % 2 ? 'piedra' : 'piedra2'));
  cols.forEach((x, c) => { for (let k = 0; k <= N; k++) { nodos[`p${c}${k}`] = [x, PASO * k, k ? zf(k) - 0.65 : 2.8]; if (k) lados.push(`p${c}${k - 1}>p${c}${k}`); } if (c) lados.push(`p${c - 1}0-p${c}0`, `p${c - 1}${N}-p${c}${N}`); });
  nodos.x = [0, H, -7]; for (const c of [0, 1, 2, 3]) lados.push(`p${c}${N}-x`);
  // almenas arriba, y las vigas de las sogas
  for (const x of [-6.6, -3.45, 0, 3.45, 6.6]) piezas.push(bloque(x, zf(N) - 0.2, 0.4, 0.2, H, H + 0.55, 'piedra2'));
  const sogas = [-1, 1].map((s) => [s * 3.45, H + 1.9, zf(N) + 1.95, 5.2]);
  for (const s of [-1, 1]) piezas.push(caja(s * 3.45, H + 0.95, zf(N) - 0.6, 0.12, 1, 0.12, 'madera'), viga(s * 3.45, zf(N) - 0.8, s * 3.45, zf(N) + 2.1, H + 1.9));
  for (const [x, z, h] of [[9.6, 5, 1.6], [-9.6, 5, 1.1]]) piezas.push(cil(x, h / 2 - 0.1, z, 0.55, h / 2 + 0.1, 'marmol'));
  return {
    ...nada, id: 'muralla', nombre: 'La Muralla', corto: 'La Muralla', modo: 'muralla', objetivo: 'Trepá, tocá la campana y volvé a empezar. ¡Ojo con los barriles!',
    radio: 14, piso: 0, muere: -4, alto: H, piezas, sogas, vigas: true, reparto: 'fila', ancho: W, paso: PASO, campana: V(0, H, -7.2), toneles: { y: H + 0.5, z: zf(N) - 1.1, vel: 2.9 }, frente: zf,
    pinchos: [[0, 2], [-3.45, 1], [3.45, 1], [-6.35, 3], [0, 4], [6.35, 3], [-3.45, 5], [3.45, 5]].map(([x, k], i) => ({ p: V(x, PASO * k, zf(k) - 0.65), r: 0.6, fase: i * 1.3 })),
    salidas: [-1.3, 1.3, -3.9, 3.9, -6.5, 6.5].map((x) => V(x, 0, 6.4)), ruta: { nodos, lados },
  };
})();

// ---- Las Sogas de Vulcano: columnas que se hunden y vuelven, y sogas para no caerse mientras tanto
const redonda = (id, x, z, r) => { const pts = []; for (let k = 0; k < 14; k++) pts.push([Math.sin(k / 14 * Math.PI * 2) * r, Math.cos(k / 14 * Math.PI * 2) * r]); return { id, anillo: 0, c: V(x, -0.35, z), pts, alto: 0.35, r }; };
const columnas = [redonda(0, 0, 0, 1.35), ...ronda(6, 4.5).map((p, k) => redonda(k + 1, p.x, p.z, 1.2))];
const lianas = {
  ...nada, id: 'lianas', nombre: 'Las Sogas de Vulcano', corto: 'Las Sogas', modo: 'lianas', objetivo: 'Las columnas se hunden. Colgate, saltá y quedate último',
  radio: 13, piso: -7, muere: -4.6, piezas: [], baldosas: columnas, columnas: true, reparto: 'ronda', cielo: 'tarde',
  sogas: [...ronda(6, 3.95, Math.PI / 6).map((p) => [p.x, 9.4, p.z, 8]), ...ronda(3, 2.3, 0.02).map((p) => [p.x, 9.4, p.z, 7.8])],
  salidas: ronda(6, 4.5),
};

// ---- El Botín: cofres en lugares altos; hay que bajarlos y llevarlos a tu círculo
const botin = (() => {
  const Y1 = 1.95, Y2 = 3.8, piezas = [bloque(0, 0, 2.7, 2.7, -0.4, Y1, 'piedra'), bloque(0, 0, 1.25, 1.25, Y1, Y2, 'marmol')], sitios = [V(0, Y2, 0)], nodos = { cc: [0, Y2, 0] }, lados = [];
  // dos pilares simples y dos con escalón
  for (const s of [-1, 1]) {
    piezas.push(bloque(s * 7.4, 0, 1.05, 1.05, -0.4, 2.2, 'piedra2')); sitios.push(V(s * 7.4, 2.2, 0)); nodos['px' + AB(s)] = [s * 7.4, 2.2, 0];
    piezas.push(bloque(0, s * 7.6, 1.05, 1.05, -0.4, Y2, 'piedra2'), bloque(-s * 2, s * 7.6, 0.95, 1.05, -0.4, Y1, 'cajon')); sitios.push(V(0, Y2, s * 7.6)); nodos['pz' + AB(s)] = [0, Y2, s * 7.6]; nodos['qz' + AB(s)] = [-s * 2.1, Y1, s * 7.6]; nodos['rz' + AB(s)] = [-s * 4.3, 0, s * 7.6]; lados.push(`rz${AB(s)}>qz${AB(s)}`, `qz${AB(s)}>pz${AB(s)}`, `pz${AB(s)}>qz${AB(s)}`, `qz${AB(s)}>rz${AB(s)}`);
  }
  for (const [n, x, z] of [['n', 0, 1], ['s', 0, -1], ['e', 1, 0], ['o', -1, 0]]) { nodos['g' + n] = [x * 4.3, 0, z * 4.3]; nodos['m' + n] = [x * 1.95, Y1, z * 1.95]; lados.push(`g${n}>m${n}`, `m${n}>cc`, `cc>m${n}`, `m${n}>g${n}`); }
  for (const [n, x, z] of [['ne', 1, 1], ['se', 1, -1], ['so', -1, -1], ['no', -1, 1]]) { nodos['g' + n] = [x * 4, 0, z * 4]; nodos['h' + n] = [x * 8.6, 0, z * 5]; lados.push(`g${n}-h${n}`); }
  lados.push('gn-gne', 'gne-ge', 'ge-gse', 'gse-gs', 'gs-gso', 'gso-go', 'go-gno', 'gno-gn', 'ge>pxA', 'go>pxB', 'hne>pxA', 'hse>pxA', 'hso>pxB', 'hno>pxB', 'pxA>ge', 'pxB>go', 'pxA>hne', 'pxB>hso', 'gno-rzA', 'gse-rzB', 'hno-rzA', 'hse-rzB');
  ronda(6, 11.6, Math.PI / 6).forEach((p, k) => { nodos['k' + k] = [p.x, 0, p.z]; lados.push(`k${k}-k${(k + 1) % 6}`); }); lados.push('k0-hne', 'k1-hne', 'k1-hse', 'k2-hse', 'k3-hso', 'k4-hso', 'k4-hno', 'k5-hno', 'k5-rzA', 'k2-rzB');
  return {
    ...nada, id: 'botin', nombre: 'El Botín del César', corto: 'El Botín', modo: 'botin', objetivo: 'Bajá los cofres y llevalos a tu círculo. Se pueden robar',
    radio: 15, piso: 0, muere: -4, piezas, sitios, reparto: 'ronda', aro: 1.55,
    sogas: [[3.7, 10.4, 3.7, 8.9], [-3.7, 10.4, -3.7, 8.9]],
    salidas: ronda(6, 12.1, Math.PI / 6), cosas: [['barril', 5, 0, 8.6], ['barril', -5, 0, -8.6], ['anfora', 8.4, 0, 4], ['anfora', -8.4, 0, -4], ['cajon', -9.6, 0, 6], ['cajon', 9.6, 0, -6]], ruta: { nodos, lados },
  };
})();

// ---- La Bomba Caliente: un patio lleno de techos, puentes y sogas para escaparse
const papa = (() => {
  const Y = 1.9, piezas = [bloque(0, 0, 1.7, 1.7, -0.4, Y, 'marmol')], nodos = { c: [0, Y, 0] }, lados = [];
  for (const [n, x, z] of [['ne', 1, 1], ['se', 1, -1], ['so', -1, -1], ['no', -1, 1]]) {
    piezas.push(bloque(x * 5.4, z * 5.4, 1.35, 1.35, -0.4, Y, x * z > 0 ? 'piedra' : 'piedra2')); nodos['b' + n] = [x * 5.4, Y, z * 5.4]; nodos['h' + n] = [x * 8, 0, z * 8]; nodos['i' + n] = [x * 2.9, 0, z * 2.9]; lados.push(`h${n}>b${n}`, `b${n}>h${n}`, `i${n}>c`, `c>i${n}`, `i${n}>b${n}`, `b${n}>i${n}`);
  }
  for (const s of [-1, 1]) {
    piezas.push(caja(0, Y - 0.09, s * 5.4, 4.1, 0.09, 0.5, 'madera'), caja(0, Y - 0.09, s * 3.3, 0.5, 0.09, 1.62, 'madera')); nodos['z' + AB(s)] = [0, Y, s * 5.4]; lados.push(`c-z${AB(s)}`);
    piezas.push(tablon(s * 9.6, 0, s * 5.4, s * 6.7, Y, s * 5.4, 1.1)); nodos['t' + AB(s)] = [s * 10, 0, s * 5.4]; nodos['w' + AB(s)] = [s * 4.8, 0, 0]; nodos['v' + AB(s)] = [0, 0, s * 8];
  }
  lados.push('bne-zA', 'bno-zA', 'bse-zB', 'bso-zB', 'tA-bne', 'tB-bso', 'tA-hne', 'tA-hse', 'tB-hso', 'tB-hno', 'wA-ine', 'wA-ise', 'wB-ino', 'wB-iso', 'wA-hne', 'wA-hse', 'wB-hno', 'wB-hso', 'vA-hne', 'vA-hno', 'vB-hse', 'vB-hso');
  for (const [x, z, h] of [[9.6, -1.6, 1.7], [-9.6, 1.6, 1.7], [3.4, 9.6, 1.2], [-3.4, -9.6, 1.2]]) piezas.push(cil(x, h / 2 - 0.1, z, 0.55, h / 2 + 0.1, 'marmol'));
  return {
    ...nada, id: 'papa', nombre: 'La Bomba Caliente', corto: 'La Bomba', modo: 'papa', objetivo: 'Tocá a otro para pasarle la bomba antes de que explote',
    radio: 12.5, piso: 0, muere: -4, piezas, reparto: 'ronda', sogas: [[4.4, 10.4, 0, 9], [-4.4, 10.4, 0, 9]],
    salidas: ronda(6, 8.6, 0.2), cosas: [['barril', 7.4, 0, 2.6], ['barril', -7.4, 0, -2.6], ['anfora', 1.2, Y, 5.4], ['anfora', -1.2, Y, -5.4]], ruta: { nodos, lados },
  };
})();

export const MINIMAPAS = { subida, muralla, lianas, botin, papa };

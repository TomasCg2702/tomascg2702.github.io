// Ladrillos para armar mapas. La misma lista de piezas arma los choques y el dibujo.
import { V } from './math.js';

export const caja = (x, y, z, hx, hy, hz, mat = 'piedra', extra = {}) => ({ t: 'caja', p: V(x, y, z), h: V(hx, hy, hz), mat, ...extra });
export const cil = (x, y, z, r, hh, mat = 'piedra', extra = {}) => ({ t: 'cil', p: V(x, y, z), r, hh, mat, ...extra });
// caja con la cara de arriba en `techo`
export const bloque = (x, z, hx, hz, piso, techo, mat, extra) => caja(x, (piso + techo) / 2, z, hx, (techo - piso) / 2, hz, mat, extra);
// tablón inclinado de A a B (puntos del medio de la cara de arriba)
export function tablon(ax, ay, az, bx, by, bz, ancho, grueso = 0.09, mat = 'madera') {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
  return caja((ax + bx) / 2, (ay + by) / 2 - grueso, (az + bz) / 2, ancho / 2, grueso, l / 2 + 0.05, mat, { ry: Math.atan2(dx, dz), rx: -Math.asin(dy / l) });
}
// viga de la que cuelga una soga: va de (ax, az) a (bx, bz) a la altura y
export const viga = (ax, az, bx, bz, y) => tablon(ax, y + 0.1, az, bx, y + 0.1, bz, 0.2, 0.1);
export const ronda = (n, r, giro = 0, y = 0) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2 + giro; return V(Math.sin(a) * r, y, Math.cos(a) * r); });
